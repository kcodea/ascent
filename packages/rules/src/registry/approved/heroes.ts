/**
 * APPROVED RULES — domain `heroes`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const HEROES_RULES: GameRule[] = [
  {
    id: 'R-HERO-01',
    title: 'An archived hero is offered by no picker in any mode, yet every stored reference to it still resolves; only the Scene Builder lists it',
    statement:
      'Archiving a hero (`HeroDef.wip`, tested by `isArchivedHero`) withholds it from every place a NEW run can be '
      + 'handed a hero: the Play hero picker (`playableHeroes`), Practice (`practiceHeroes`), generated rival seats in '
      + 'a lobby (`createRunLobby`), Practice bot portraits (`createPracticeBotLobby`), synthesized opponent-pool '
      + 'boards (`synthesizeWaveFromCurve`), the Compendium Heroes tab, and the Mimic / Void / Power Shifter power '
      + 'Discovers (`powerDiscoverPool`). The def stays in `HEROES` / `HERO_INDEX`, so `getHero(id)` resolves it by id '
      + 'with its own name and portrait: saved runs, replays, the recorded snapshot seat of a real player, baked '
      + '`opponentPool.data.ts` boards, Career history and leaderboards all keep showing it. The Scene Builder hero '
      + 'picker lists every hero, archived ones marked "(archived)", and can start a sandbox on one.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (archive heroes)', quote: 'Archive these heroes. (remove them from all modes but keep them in the game. they should only show in scene builder)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (owner rulings: Mimic / Power Shifter never offer an archived hero power)', quote: 'yes keep it that way' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-08-28 (Fi + Coran archive)', quote: 'coran and fi should be archived for now. they will be redesigned and should not show in our hero list for practice nor play' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-01 (Runesmith + Guardian re-activated)', quote: 're-activate runesmith and guardian in the game' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Rayse re-activated)', quote: 'unarchive rayse' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-15 (six heroes re-enabled)', quote: 're-enable gorun, foreman flint, underdweller, pete, and membrance' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-15 (Emissary re-enabled)', quote: 're-enable emissary as well' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-05 (Cindara re-activated with her Ancients)', quote: 're-activate cindara' },
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (Fibbsy, Harlan, Odelle and Tiff back with their Ancients)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/heroes.ts HeroDef.wip / isArchivedHero / playableHeroes / practiceHeroes / powerDiscoverPool; packages/ui/src/SceneBuilder.tsx HERO_OPTIONS' },
    ],
    currentBehaviour:
      'Conforms as of 2026-12-29. Archived: Fi, Coran (2026-08-28), Void (2026-09-16) and 5 of the 2026-09-24 batch: '
      + 'Aevor, Devourer, Jensen (jenkins), Sable, Yirin (rohan). Runesmith and '
      + 'Guardian (runeguard) were re-activated on 2026-10-01, Rayse on 2026-10-02, Pete, Foreman Flint (flint), '
      + 'Emissary (vale), Underdweller, Membrance and Gorun on 2026-10-15, Cindara on 2026-12-05, and Fibbsy, Harlan, Odelle and Tiff on 2026-12-29 (with six Ancients each; '
      + 'Runesmith and Guardian got theirs the same day). '
      + 'Djinni, Chronos, Chaos and the tutorial-only Aster carry the same flag.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/heroArchive.test.ts', 'packages/ui/src/sceneBuilderPanel.test.tsx'],
      lastVerifiedAt: '2026-12-05',
    },
  },
  {
    id: 'R-ANC-CINDARA-01',
    title: "Cindara's Ancients reshape Hoard: Death, Fortune, War, Genesis, Time and Bonds",
    statement:
      "Hoard is Avenge (4): summon a Whelp at the current Hoard size that attacks immediately, then improve your Whelps +2/+2. "
      + 'Death: the first Cindara Whelp to die each combat comes back at the current Hoard size with full Health, where it died, '
      + 'and attacks at once (once per combat). Fortune: every Cindara Whelp summoned banks 1 Gold next turn, in combat and when '
      + "one is played from hand in the Shop. War: Hoard's buff goes to every friendly Dragon for that combat, not only the "
      + 'Whelps. Genesis: the first time Hoard fires each combat, a Cindara Whelp goes to hand at the size Hoard just reached; '
      + 'Cindara Whelps in hand grow with every later fire, and one on the Shop board keeps the growth after the fight. Time: '
      + 'Start of Combat, Hoard fires once (it counts as a fire for Genesis). Bonds: Hoard improves by +4/+4 instead of +2/+2, '
      + 'so every Whelp still matches.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-05 (Cindara re-activated with her Ancients)', quote: "Bonds - Hoard's buff is increased to +4/+4." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-05 (Death size, Fortune scope)', quote: 'Hoard size, full Health / Both, Shop and combat' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (hoardFire, QuestCombatMods.ancientHoard), packages/sim/src/ancients.ts (ANCIENT_PAIRINGS.cindara, cindaraCombatMods, cindaraOnPlay), packages/sim/src/reducer.ts (settle: board Whelps keep the growth)' },
    ],
    currentBehaviour: 'Built 2026-12-05 (feat/cindara-reactivate).',
    example: 'With Bonds and two Hoard fires: the first Whelp lands 1/1, the second 5/5, and the first is buffed to 5/5.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsCindara.test.ts', 'packages/sim/src/ancientProcCases.g6.testkit.ts'], lastVerifiedAt: '2026-12-05' },
  },
  {
    id: 'R-ANCWARDEN-01',
    title: 'Warden × Ancient of Death: Aegis destroys its target and gives its Attack and Ward to a random friendly minion, one without Ward first',
    statement:
      'With the Ancient of Death, the Warden\'s Aegis picks a friendly minion to destroy. The recipient is RANDOM, chosen '
      + 'before the destroy from the other friendly minions: one without Ward if any exists, else a random Warded one. It '
      + 'needs two friendly minions. The destroy is a real Shop death (its Echo, the death watchers and '
      + 'counters, a Rebirth or Rise return). The recipient permanently gains the Attack the victim had and Ward (a '
      + 'Resilient Ward on the victim travels as a Resilient Ward). The power is REPLACED: no +5 Attack wave follows '
      + '(judgement call pending the owner).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'Aegis destroys a friendly minion and gives its Attack and Ward to a friendly minion.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Death rework)', quote: 'Warden\'s ancient of death should give attack and ward to a RANDOM friendly minion. it will smart target minions without ward first, if all other minions have ward it is a random warded minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts aegisDestroyGivesAttackAndWard / ancientAegisRecipient / ancientAegisDestroyAndGive; packages/sim/src/reducer.ts heroPower grantWard' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCWARDEN-02',
    title: 'Warden × Ancient of Fortune: each friendly Ward that breaks in combat pays 2 Gold next turn',
    statement:
      'Every FRIENDLY Ward that breaks in the player\'s fight adds 2 Gold to the next turn\'s Gold, stacking per break. A '
      + 'Resilient Ward\'s first hit (the downgrade) is not a break. Aegis keeps its normal effect.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'When a Ward breaks in combat, gain 2 gold next turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts wardBreakGold / ancientAfterCombat; packages/core/src/combat/simulate.ts wardBreakLog (ancientTrackWardBreaks)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts', 'packages/core/src/combat/resilientWard.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCWARDEN-03',
    title: 'Warden × Ancient of War: Aegis on a minion that already has Ward gives it Resilient Ward',
    statement:
      'With the Ancient of War picked, every Aegis on a friendly minion that ALREADY has Ward upgrades that Ward to '
      + 'Resilient Ward (a standing rule, not a one-shot). An Aegis on a minion without Ward gives it a plain Ward, as '
      + 'usual. Either way the usual +5 Attack to every minion with Ward follows. Replaces the earlier "your next Aegis '
      + 'grants Resilient Ward" (owner 2026-09-26).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'Your next Aegis grants Resilient Ward. It takes 2 hits to break.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (War rework)', quote: "warden's ancient of war should be using aegis on a warded minion grants it resilient ward" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts aegisUpgradesWardToResilient / ancientAegisResilient(state, hadWard); packages/sim/src/reducer.ts heroPower grantWard' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCWARDEN-04',
    title: 'Warden × Ancient of Genesis: every 3 friendly Ward breaks (counted across combats) get a copy of one of those minions',
    statement:
      'A running count of FRIENDLY Ward breaks in combat, carried across combats from the pick. Every 3rd break gets a plain '
      + 'copy (to hand, the board when the hand is full) of a random minion whose Ward broke in that window of 3; the '
      + 'window then restarts. The power text prints the live countdown. REAL-TIME (owner 2026-09-26, R-REALTIME-01): the '
      + 'copy is granted DURING the fight, the moment the 3rd Ward breaks (a live toHand), never at settle.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'When 3 Wards break in combat, get a copy of one of the Warded minions.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Genesis timing)', quote: "warden's genesis grant should be in real-time not at combat resolution." },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts wardBreaksGetCopy / ancientCombatMods (ancientWardCopy) / ancientAfterCombat; packages/core/src/combat/simulate.ts the Ward-break site' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCWARDEN-05',
    title: 'Warden × Ancient of Time: End of Turn, every friendly minion with Ward gains +5/+5 permanently',
    statement:
      'A recurring End-of-Turn effect (its own beat, projected, repeated by End-of-Turn multipliers and replays like every '
      + 'recurrence): each friendly minion that has Ward at that moment (a Resilient Ward counts) gains +5/+5, permanently, '
      + 'before the fight is prepared.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'End of Turn: Give your Warded minions +5/+5.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotBuffWarded; packages/sim/src/recruit.ts recurringEotEffects (ancientTimeWard)' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-14 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCWARDEN-06',
    title: 'Warden × Ancient of Bonds: a Warded minion gaining stats gives another Warded minion +5 Attack, never re-triggering',
    statement:
      'Whenever a friendly minion with Ward gains stats (any source, any phase), a random OTHER friendly minion with Ward '
      + 'gains +5 Attack. That +5 never triggers Bonds again. Shop: one fire per gaining minion per action (the per-action '
      + 'stat diff, plus an End-of-Turn pass so End-of-Turn gains react before the fight), permanent. Combat: one fire per '
      + 'gain as it lands (`ctx.buff`), and like every combat gain it lasts the fight unless the recipient is Engraved.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Warden Ancients)', quote: 'When a Warded minion gains stats, give another Warded minion +5 attack. this doesnt re-trigger itself' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts wardedGainBuffsWarded / ancientBondsReact; packages/core/src/combat/simulate.ts ctx.buff (ancientBonds, ancientBondsFiring)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsWarden.test.ts', 'packages/core/src/combat/resilientWard.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCAUCT-01',
    title: 'Auctioneer × Ancient of Death: Pulse triggers the Shout one more time, then destroys the minion',
    statement:
      'With the Ancient of Death, Pulse fires the chosen minion\'s Shout twice (the base replay plus one more, each through the shared replay path, so a gild or Drakko applies to each), then destroys it. The destroy is a real Shop death (its Echo, the death watchers, a Rebirth or Rise return). A minion with no Shout cannot be Pulsed.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Auctioneer Ancients)', quote: 'Pulse triggers the chosen minion\'s Shout an additional time, then destroys it.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pulseRepeatThenDestroy; packages/sim/src/reducer.ts heroPower replayBattlecry' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCAUCT-02',
    title: 'Auctioneer × Ancient of Fortune: every Shout fired in the Shop phase banks 1 Gold for next turn',
    statement:
      'Every Shout FIRE in the Shop phase (played from hand, Pulse, any replay, End-of-Turn replays; a Drakko repeat is its own fire) adds 1 Gold to next turn\'s Gold the moment it fires. Shouts fired in combat do not count, because the text says Shop phase. The power text prints the Gold banked so far this turn.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Auctioneer Ancients)', quote: 'Whenever you trigger a Shout during the Shop phase, gain 1 Gold next turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts shopShoutGold / ancientOnShopShout; packages/sim/src/recruit.ts fireBattlecryTriggered' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-17 by R-ANCFORT-AUCT-01 (the pairing changed). Was: Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCAUCT-03',
    title: 'Auctioneer × Ancient of War: the Pulsed minion also gains "Rally: trigger this minion\'s Shout"',
    statement:
      'Pulse fires the Shout as normal, then the target permanently gains the Rally keyword and a grafted Rally (`grantedEffects`: `rallyTriggerOwnShout`) that fires its own Shout each time it attacks, in real time, through the shared combat Shout path (a counted shout event, Drakko folded, `battlecryTriggered` for every watcher). It also works on a Shop Rally. One graft per minion: a second Pulse does not stack it. The card prints the granted Rally on every surface.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Auctioneer Ancients)', quote: 'The minion you Pulse gains \'Rally: trigger this minion\'s Shout\'' },
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: 'Does the granted Rally stack on one minion? Owner picked: No stacking, but permanent' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pulseGrantsRallyShout / ancientAfterPulse; packages/core/src/effects/arena.ts rallyTriggerOwnShout; packages/ui/src/instView.ts GRANTED_RALLY_SHOUT_NOTE' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26; owner confirmed permanent and non-stacking 2026-11-16, now printed: "It is permanent and does not stack."). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-ANCAUCT-04',
    title: 'Auctioneer × Ancient of Genesis: Pulse becomes a 2 Gold Discover of a Shout minion',
    statement:
      'With the Ancient of Genesis, Pulse is replaced: untargeted, 2 Gold, still once per turn, it opens a Discover of minions with a Shout from the run\'s pool at your Shop tier or below (the Help Wanted convention).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Auctioneer Ancients)', quote: 'Pulse becomes: 2g - Discover a Shout minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pulseDiscoverShout + power override; packages/sim/src/heroes.ts activePowers; packages/sim/src/reducer.ts heroPower replayBattlecry' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCAUCT-05',
    title: 'Auctioneer × Ancient of Time: Pulse is passive; Start of Combat triggers the left-most and right-most Shouts',
    statement:
      'With the Ancient of Time, Pulse becomes passive (never activatable). At Start of Combat the left-most and the right-most living friendly minions that have a Shout each fire it once, through the shared combat Shout path, so every Shout watcher and tally hears them. When they are the same minion (only one Shout on the board) it fires once.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Auctioneer Ancients)', quote: 'Pulse becomes passive. Start of Combat: trigger your left-most and right-most Shouts. If you have only one Shout, trigger it once.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts socTriggerEdgeShouts + power override; packages/core/src/combat/simulate.ts ancientEdgeShouts' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-01',
    title: "Lord of the Risen × Ancient of Death: Undying's target gains Rise again after it Rises, once per combat (a blue Rise)",
    statement:
      'With the Ancient of Death, the minion Undying marked regains Rise the moment it returns from its Rise in combat, once per combat, so it can Rise a second time that fight; its third death is final. The regained Rise shows as a BLUE copy of the Rise look (the idle dome and wisps, and its return FX). A body that regains Rise still reads as having died for every per-exchange death check (kill credit, the Flurry second-swing rule, the vanguard rule).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: "Undying's target gains Rise after rising. (Once per combat.) — with this, copy the existing rise effect, except make it blue instead of green" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts undyingRegainsRise; packages/core/src/combat/simulate.ts killOrReborn (ancientUndying.regainRise) + risesOf' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-02',
    title: 'Lord of the Risen × Ancient of Fortune: every friendly Rise in combat banks 1 Gold for next turn',
    statement:
      "With the Ancient of Fortune, every friendly Rise in combat is counted the moment it happens (a Rise whose return overflowed does not count) and adds 1 Gold to next turn's Gold. The power text prints the Gold the last combat banked.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: 'When a minion Rises each combat, gain 1 Gold next turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts riseGold / ancientAfterCombat; packages/core/src/combat/simulate.ts onRise listener (ancientCountRises)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-03',
    title: 'Lord of the Risen × Ancient of War: the Undying target Rises with double Attack and attacks immediately (a red Rise)',
    statement:
      'With the Ancient of War, every Rise of the minion Undying marked returns it with double the Attack it returns with, and it attacks immediately: it cuts the line like any "attacks immediately" summon (R-ORD-05), striking once its return settles, before the next normal attacker, and between the two swings of a Flurry. Its Rise shows as a RED copy of the Rise look, in the Shop and in combat.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: 'The minion chosen by Undying returns with double Attack and attacks immediately. — copy the existing rise effect, except make it red instead of green' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts undyingReturnsDoubleAndAttacks / ancientRiseTint; packages/core/src/combat/simulate.ts killOrReborn (ancientUndying.war) + the interrupting queue item' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-04',
    title: 'Lord of the Risen × Ancient of Genesis: every summon in combat summons an extra copy; an extra that does not fit is an overflow',
    statement:
      'With the Ancient of Genesis, every friendly summon in combat summons one more copy of what it summoned, through the normal summon path: Echo summons, token summons, hand summons, fills, and every Rise or Rebirth return (the copy of a returned body comes at its return stats, without Rise or Rebirth). The copy counts as a summon for every watcher and tally. On a full board the copy is a real overflow: it fires every overflow watcher, exactly like any summon that did not fit. A copy never makes copies of its own.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: 'Your summons summon an extra minion in combat. — adds 1 to any and all summon effects in combat, including rise.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Risen Ancients, owner answers)', quote: 'make sure these count as overflows, this is important. this also makes echo summons summon an extra body.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts summonsSummonExtra; packages/core/src/combat/simulate.ts placeSummon (summonGenesisExtras) + summonReturnExtras' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-17 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-05',
    title: 'Lord of the Risen × Ancient of Time: Start of Turn, your minions gain +3/+2 for each minion summoned in the last combat',
    statement:
      "With the Ancient of Time, every friendly minion summoned in combat is counted at the summon-entry chokepoint (hand summons, Echo summons, tokens, Rise and Rebirth returns, Genesis copies), and the next Start of Turn gives every minion on your board +3/+2 per counted summon, permanently. Only the previous combat counts. The power text prints the last combat's count and the grant it paid.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: 'Start of Turn: Give your minions +3/+2 for every minion summoned in combat. — summoned counts anything from hand, echo summons, and rising bodies.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Risen Ancients, owner answers)', quote: 'TIME: confirmed, previous combat only.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts sotBuffPerCombatSummon / ancientStartOfTurn; packages/core/src/combat/simulate.ts summonEntryEffects (ancientCountSummons)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-06',
    title: 'Lord of the Risen × Ancient of Bonds: when a minion Rises, trigger the Echo of a minion next to it',
    statement:
      'With the Ancient of Bonds, whenever a friendly minion Rises (combat and Shop), the Echo of a living minion next to it fires right then, through the shared Echo path (every Echo multiplier and the Echo tally apply; in combat it is attributed to the risen body). When both neighbours have an Echo, one is picked at random; when neither has one, nothing happens. It stacks with every other Rise and Echo effect.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Lord of the Risen Ancients)', quote: 'When a minion Rises, trigger an adjacent Echo. — this stacks with any other potential effects and triggers happening of course.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Risen Ancients, owner answers)', quote: 'BONDS: confirmed (random adjacent Echo if both neighbours have one, nothing if neither; stacks with everything else).' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts riseTriggersAdjacentEcho / ancientOnShopRise; packages/core/src/combat/simulate.ts onRise listener (ancientRiseEcho); packages/sim/src/recruit.ts riseReturn' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-26). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRisen.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCRISEN-07',
    title: 'Lord of the Risen x Ancient of Time: the summon tally ticks live during the fight, and the grant pays the previous combat only',
    statement:
      'The Undying (Time) power text counts friendly summons IN REAL TIME: during a fight it prints "This combat: N '
      + 'summoned (+3N/+2N)" and N climbs on the replay beat of each summon (the same step-tagged tally the quest panel '
      + 'reads), never jumping to the final number at combat start or appearing only at resolution. Once the fight '
      + 'settles it prints "Last combat: N summoned", exactly the count the next Start of Turn pays. The payout uses the '
      + 'previous combat only, never a running total, and plays as its own Start of Turn beat (R-SOT-BEAT-01).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Undying (Time) tooltip screenshot)', quote: 'this hero power is tallying at resolution, not in real time. please confirm our oracle states we default to real time updates and fix this.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientPowerText ({timeWhen}, AncientPowerLive.combatSummons); packages/sim/src/recruit.ts HeroPowerLive.summons; packages/ui/src/StatusBar.tsx (combatQuestDelta.summonCombat); packages/ui/src/useCombatReplay.ts questDelta' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-26: the text printed the banked count of the previous fight for the whole fight and changed only at settle (R-REALTIME-01).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/risenTimeRealtime.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ENCHANTFX-01',
    title: 'Ayse: the Enchanted shop-card sparkle hides while an overlay covers the shop',
    statement:
      'The looping Enchanted effect on a shop card (Ayse, Lucky Seat) draws on the shared effects canvas, which sits '
      + 'above board-covering overlays. While one is open (Discover, Choose One, a quest or Runeforge offer, a scouted '
      + 'board, the Fight Recap, the Ancient awakening and offer) the loop hides, and it shows again when the overlay '
      + 'closes. It never bleeds through an overlay. It stops for combat, and while the card is dragged it goes with the card, in front of it.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Ancient awakening screenshot)', quote: 'small bug - an ayse card bleeds through the animation' },
      { kind: 'code', ref: 'packages/ui/src/useCiaEnchantedFx.ts overlayCoversShop (`hidden`: under modalup / ancgate / ancoffer nothing of it is drawn)' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-26: the sparkle showed through the Ancient awakening backdrop. Since 2026-12-28 it is hearts and a soft pink ring, and it no longer hides during a drag.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/enchantedUnderOverlays.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-ANCALBUS-01',
    title: 'Albus × Ancient of Death: Echo minions discovered by Empowerment gain Rise',
    statement:
      'With the Ancient of Death, the minion an Empowerment Discover produces gains Rise when it has an Echo. The pick replaces the Shop offer, so the Rise rides the offer and is baked in when it is bought; when the targeted offer was already gone and the pick went to hand, the hand card gains it. A pick without an Echo, and every other Discover, gains nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'Death: Echo minions discovered from Empowerment gain Rise.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts empowerEchoGainsRise / ancientOnEmpowerPick; packages/sim/src/reducer.ts takeDiscoverPick' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCALBUS-02',
    title: 'Albus × Ancient of Fortune: minions discovered by Empowerment are free',
    statement:
      'With the Ancient of Fortune, the Shop offer an Empowerment Discover produces costs 0 Gold to buy (its set price, ShopCard.cost). Empowerment itself still costs its 1 Gold.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'Fortunte: Minions discovered by Empowerment are free.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts empowerFree / ancientOnEmpowerPick' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCALBUS-03',
    title: 'Albus × Ancient of War: a hero-level Pummel (80) over all your minions pays 2 Strange Revisions, once per combat, mid-fight',
    statement:
      "With the Ancient of War, every hit a friendly minion lands in combat (the same hits the Pummel keyword counts: not a popped Ward, not Immune, not 0) adds to ONE hero-level tally, with Heavy Hand's extra share. The tally follows the Pummel keyword: it is lifetime (carried across combats), and the hit that crosses a multiple of 80 gets 2 Strange Revisions to hand right then, mid-fight (a live toHand), at most once per combat; crossings past that are spent. The power text prints the live progress toward the next 80 and ticks with each hit during a fight (R-REALTIME-01).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'War: Pummel (80): Get 2 Strange Revisions. (Once per Combat)' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pummelGrantsCards; packages/core/src/combat/simulate.ts noteAncientPummel (ancientPummel); packages/ui/src/useCombatReplay.ts questDelta.friendlyDamage; packages/ui/src/StatusBar.tsx' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCALBUS-04',
    title: 'Albus × Ancient of Genesis: Empowerment costs 3 Gold and also sends a copy of the chosen minion to hand',
    statement:
      'With the Ancient of Genesis, Empowerment costs 3 Gold. After the pick replaces the Shop offer, a plain copy of the chosen minion goes to your hand (the board when the hand is full), so you have the offer to buy plus the copy.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'Genesis: Empowerment costs 3g. You also get a copy of the chosen minion sent to your hand.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts empowerCopyToHand + power override (cost 3)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCALBUS-05',
    title: 'Albus × Ancient of Time: Empowerment becomes passive; Start of Turn Discovers a minion from the tier above your Shop tier',
    statement:
      'With the Ancient of Time, Empowerment is passive (never activatable). Every Start of Turn opens a Discover of a minion from exactly one tier above your Shop tier, as its own Start of Turn beat (R-SOT-BEAT-01). At the top the tier is clamped the way Empowerment clamps: at Tier 6 it Discovers Tier 6 minions; Tier 7 only from a Tier 7 Shop (R-RANDOM-TIER7-01, 2026-10-21: Tier 7 access alone no longer opens it). The power text prints the live tier.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'Time: Empowerment becomes Start of Turn: Discover a minion from the tier above you.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts sotDiscoverTierAbove / albusStartOfTurn / albusTimeTier + power override (passive)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCALBUS-06',
    title: 'Albus × Ancient of Bonds: playing an odd (even) tier minion gives your other odd (even) tier minions +3/+3',
    statement:
      'With the Ancient of Bonds, playing a minion from hand whose tier is odd gives every OTHER friendly board minion of an odd tier +3/+3, permanently, right then; an even-tier play does the same for even tiers. The played minion itself is not included. Combat has no play from hand (a hand summon is a summon, not a play), so this is Shop-phase only.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Albus Ancients)', quote: 'Bonds: Playing odd tier units grants +3/+3 to friendly odd tier units. Playing even tier units grants +3/+3 to friendly even tier units.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts playParityBuff / ancientOnPlay; packages/sim/src/recruit.ts playCard' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-28). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAlbus.test.ts'], lastVerifiedAt: '2026-09-28' },
  },
  {
    id: 'R-ANCHUNCH-01',
    title: 'Hunch × Ancient of Death: Avenge (4), improve your spells by +1/+1',
    statement:
      'With the Ancient of Death, every 4th friendly death in a combat improves your spells by +1/+1 (spell power, permanent), the moment the 4th death lands, through the same channel as Appraisal: Mastery multiplies the improvement and Fury fires it again. Avenge is a combat keyword, so this counts combat deaths only. The power text prints the Avenge progress and the total improvement so far, live during the fight. The hero power shows the deaths still needed in its centre, counting down live and back to 4 after each trigger, and the +1/+1 plays at the hero power, never on the board (owner 2026-09-30).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'Death - Avenge (4) Improve your spells by +1/+1.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeImproveSpells / hunchLive; packages/core/src/combat/simulate.ts ancientAvengeSpells (avenge bus, grantSpellPower)' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCFIX-10 (owner: the Avenge counts Shop deaths too). Was: Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCHUNCH-02',
    title: 'Hunch × Ancient of Fortune: each Rounded Spellbook use also gives +1 max Gold',
    statement:
      'With the Ancient of Fortune, every Rounded Spellbook use that hands over its copy also raises your max Gold by 1, permanently, through the Gold Font channel (above the natural Gold curve; no extra Gold this turn). Once per use, not once per copy. The power text prints the max Gold granted so far.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'Fortune - Rounded Spellbook also increases max gold by 1.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts spellbookMaxGold / ancientOnSpellbook; packages/sim/src/reducer.ts roundedSpellbook branch' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCHUNCH-03',
    title: 'Hunch × Ancient of War: your Shop Spells cast an additional time in combat',
    statement:
      "With the Ancient of War, every Shop Spell your side casts in combat resolves one extra time, as a genuine second cast (every cast watcher sees it). It is Runebloom Matriarch's combat cast channel, granted by the hero for the whole fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'War - Shop Spells cast an additional time in combat' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts shopSpellsCastExtraInCombat; packages/core/src/combat/simulate.ts spellCastExtra (ancientSpellCastExtra); packages/core/src/effects/factories.ts castInCombat' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCHUNCH-04',
    title: 'Hunch × Ancient of Genesis: every 5 spells cast recharges Rounded Spellbook at 1 Gold',
    statement:
      'With the Ancient of Genesis, every spell you cast (Shop spells, Gifts and Rubies; reward tokens never count) adds to a running count that carries across turns and phases. Every 5th recharges Rounded Spellbook (usable again this turn if already used) and sets its price to 1 Gold, never raising a lower price; it then keeps shrinking by 1 per turn as usual. A recharge earned by combat casts prices the next Shop at 1 Gold. The power text prints how many spells are left, live during a fight.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'Genesis - Casting 5 spells resets rounded spellbook at 1g' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts spellsRechargeSpellbook / hunchGenesisTick / ancientOnSpellCast / ancientAfterCombat; packages/sim/src/recruit.ts noteSpellForCountRunes' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCHUNCH-05',
    title: 'Hunch × Ancient of Time: spells from Rounded Spellbook cast twice',
    statement:
      'With the Ancient of Time, each copy Rounded Spellbook hands over is stamped to cast twice (a per-card multiplier, like the other "casts twice" effects). Playing it resolves two genuine casts, each its own cast with its own tick, and the hand badge shows x2.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'Time - Spells from rounded spellbook cast twice.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts spellbookCastsTwice / ancientOnSpellbook; packages/sim/src/recruit.ts spellCastsWithout (castMult)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCHUNCH-06',
    title: 'Hunch × Ancient of Bonds: casting a spell gives your left-most and right-most minions +2/+3',
    statement:
      'With the Ancient of Bonds, every spell you cast gives your left-most and right-most minions +2/+3 right then. A lone minion is both ends and gains it once. In the Shop every spell counts (Shop spells, Gifts, Rubies) and the gain is permanent; in combat every spell cast buffs the left-most and right-most living minions for the fight (the standing combat buff rule).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Hunch Ancients)', quote: 'Bonds - Casting spells grants your left and right-most minion +2/+3.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts spellCastBuffsEdges / ancientOnSpellCast; packages/core/src/combat/simulate.ts ctx.castSpell (ancientSpellEdges)' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-12 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsHunch.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-MIMIC-01',
    title: "Kindness is not in Mimic's hero power pool",
    statement:
      "Mimic's per-turn power Discover never offers Kindness (Great Presence). Power Shifter draws from the same pool, so it never offers Kindness either. Void still can.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-29', quote: "mimic can get kindness hero power which is bad. kindness should not be in mimic's pool" },
      { kind: 'code', ref: 'packages/sim/src/heroes.ts MIMIC_EXCLUDED / powerDiscoverPool' },
    ],
    currentBehaviour: 'Conforms (fixed 2026-09-29).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/heroBatchAug22.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-MIMIC-02',
    title: "Rascal's All In is not in Mimic's hero power pool",
    statement:
      "Mimic's per-turn power Discover never offers Rascal (All In). Power Shifter draws from the same pool, so it never offers All In either. Void still can.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-07', quote: 'bug: mimic shouldnt be able to discover all in' },
      { kind: 'code', ref: 'packages/sim/src/heroes.ts MIMIC_EXCLUDED / powerDiscoverPool' },
    ],
    currentBehaviour: 'Conforms (fixed 2026-12-07).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/heroBatchAug22.test.ts'], lastVerifiedAt: '2026-12-07' },
  },
  {
    id: 'R-ANCFRANK-01',
    title: 'Frantic Frank × Ancient of Death: Clearance destroys your left-most minion, and the first minion you buy from it is free',
    statement:
      "With the Ancient of Death, Clearance refreshes the Shop as usual, stamps its minions at 0 Gold instead of 2, then destroys your left-most board minion (a real Shop death: its Echo, the death watchers, a Rebirth or Rise return; an empty board skips it). The FIRST Clearance minion you buy is free; that buy re-prices the rest of the set to the Clearance 2 Gold. A later ordinary refresh builds un-stamped offers, so the free buy never carries past its Clearance Shop. The Clearance offers' price coins and the power text (\"Free buy ready.\") show the free buy live.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients, Death revised the same day)', quote: 'make death - destroy leftmost minion and makes the first minion you buy from clearance free' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts clearanceDestroyFirstFree / ancientMarkClearanceOffer / ancientAfterClearance / ancientOnClearanceBuy; packages/sim/src/reducer.ts clearance branch + buy' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCFRANK-02',
    title: 'Frantic Frank × Ancient of Fortune: Clearance minions sell for 2 Gold',
    statement:
      'With the Ancient of Fortune, a minion bought from a Clearance-marked Shop offer is a Clearance minion (a per-instance mark, BoardCard.clearanceBuy, that survives combat, saves and hand/board moves) and sells for 2 Gold (never less than it would sell for anyway). Every sale path reads it through sellValueOf, so the sell float shows the same number. The card text of the minion prints its current sale price as a blue note, "Sells for 2 Gold." (or its higher real value), on the Shop surfaces (board, hand, hover); never for other minions or without Fortune (owner 2026-09-30).',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients)', quote: 'Fortune - Clearance minions sell for 2g' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients, Fortune review)', quote: 'just add sells for 2g if it is a fortune frank purchase' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts clearanceSellValue / ancientClearanceSellValue; packages/sim/src/recruit.ts sellValueOf' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts', 'packages/ui/src/ancientsFrankText.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCFRANK-03',
    title: 'Frantic Frank × Ancient of War: Avenge (3) gains a Clearance stack; each stack is one more Clearance use',
    statement:
      "With the Ancient of War, every 3rd friendly death in a combat (the Avenge count, a hero-level Avenge like Cindara's Hoard; Fury fires it again) gains one Clearance stack right then, mid-fight (a questTrigger the replay counts, so the power text's banked count ticks live, R-REALTIME-01). Stacks are banked and kept across turns until used. Once the turn's own Clearance is spent, each further Clearance that turn takes one stack (and still costs its Gold); with no charge and no stack it is refused. Avenge is a combat trigger, so Shop deaths do not count. While 2 or more uses are available (the turn's own use + banked stacks + stacks gained so far in the fight on screen) the power shows that count in RED at its top centre (owner 2026-09-30), re-keyed so each change bumps, and each stack gained mid-fight pops the power with the one-shot hero-power spark; the tooltip then says how many uses are left instead of \"once per turn\". The Avenge (3) countdown (friendly deaths still needed for the next stack: 3 in the Shop, counting down with the fight's deaths, back to 3 after each stack) sits in the CENTRE of the power on a dark disc, live (owner 2026-09-30).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients)', quote: 'War - Avenge (3): Gain a Clearance stack. this lets clearance be used more than once per turn' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients, War review on 5173)', quote: 'when there are multiple stacks of clearance, show the # in Red in the center top of the hero power' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients, War review on 5173)', quote: 'can you show it in the center of the hero power when war is active' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeClearanceStack; packages/core/src/combat/simulate.ts ancientClearanceStacks avenge listener; packages/sim/src/reducer.ts heroPower stackUse; packages/ui/src/StatusBar.tsx canHero' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-04 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCFRANK-04',
    title: 'Frantic Frank × Ancient of Genesis: Clearance costs 3 Gold and refreshes with minions of your most common type',
    statement:
      "With the Ancient of Genesis, Clearance costs 3 Gold, and its refresh draws only minions of your board's most common type (the Reinforcing Ale rule: both types of a dual-type card count, ties go to the first seen on the board), still stamped at the Clearance 2 Gold. The narrowing applies to that one roll only; a type with no stock left at your tier falls back to the ordinary draw, and a board with no type refreshes normally. The power text names the type it would refresh into right now.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients)', quote: 'Genesis - Clearance costs 3g but refreshes with minions of your most common type.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts clearanceTopTribe / ancientClearanceRefresh + power override (cost 3); packages/sim/src/shop.ts rollShopRow (rollTribe)' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCFRANK-05',
    title: 'Frantic Frank × Ancient of Time: Clearance becomes "The first 3 minions you buy each turn cost 2 Gold"',
    statement:
      'With the Ancient of Time, Clearance is passive (never activatable), and like every passive power it has no price, so no cost coin shows (heroPowerCostOf returns 0 for a passive power; the same holds for the Time pairings of Albus and the Auctioneer). The first 3 minions you buy each turn (every minion buy counts, the Starform included) have their price capped at 2 Gold in offerBuyPrice, the one price the buy charges and the coin shows; other discounts still apply on top. The count resets each turn, and the power text prints how many discounted buys are left this turn. A displaced (held) offer restored at its flat price is not discounted and does not count.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients)', quote: 'Time - Clearance becomes "The first 3 minions you buy each turn cost 2g."' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts firstBuysCost / ancientTimePrice / ancientNoteMinionBuy + power override (passive); packages/sim/src/reducer.ts offerBuyPrice' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCFRANK-06',
    title: "Frantic Frank × Ancient of Bonds: selling a Clearance minion gives its stats to a random friendly minion",
    statement:
      "With the Ancient of Bonds, selling a Clearance minion (through the shared sale path, settleMinionSale) gives its CURRENT Attack and Health to a random friendly board minion, permanently, right then, with its beat: a buff tendril from the slot the sold minion left to the recipient (a deathrattle-kind capture keyed on the sold uid) and the recipient's stat pop. The sold minion is gone first, so it is never its own recipient; with no other minion nothing happens. Sales only happen in the Shop.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-30 (Frank Ancients)', quote: 'Bonds - Selling Clearance minions grants the minions stats to a random friendly minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts clearanceSaleGivesStats / ancientOnSale; packages/sim/src/recruit.ts settleMinionSale' },
    ],
    currentBehaviour: 'Conforms (built 2026-09-30). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFrank.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-ANCXEROX-01',
    title: 'Xerox × Ancient of Death: Avenge (5) summons a copy of your highest Attack minion, Shop and combat',
    statement:
      "With the Ancient of Death, Xerox has a hero-level Avenge (5) on ONE running count of friendly deaths across the Shop and combat (the Body Counting meter shape: Shop deaths tick it at fireOnFriendDeath, combat carries it in and settle adds the fight's deaths). Every 5th death summons an exact copy (Copy Machine's meaning: current stats, keywords, gilding; in combat the body's current stats with its Ward and Rise state) of your highest-Attack living minion, ties to the left-most, beside it. A full board copies nothing. In combat it fires mid-fight on the death that completes the count, and Fury fires it again like every hero Avenge. The power prints the deaths still needed, live through a fight, and the countdown sits in the centre of the power.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'death - Avenge (5): Summon a copy of your highest attack minion' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeCopyTopAttack / ancientXeroxShopDeath / ancientXeroxAvengeLeft; packages/core/src/combat/simulate.ts ancientXeroxAvenge avenge listener' },
    ],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCXEROX-02',
    title: 'Xerox × Ancient of Fortune: gain 4 Gold next turn for every pair on your board',
    statement:
      'With the Ancient of Fortune, at End of Turn Xerox banks 4 Gold for next turn for every PAIR on the board: two minions of the same card (a Gilded and a plain copy of one card are the same card), counted as floor(n / 2) per card. It is a virtual recurring End-of-Turn entry, so End of Turn repeats and replays fire it like every other recurrence. The power prints the pairs on the board right now and the Gold they would bank.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'fortune - Gain 4g next turn for every pair you have on board' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pairsGoldNextTurn / boardPairs / ancientRunXeroxPairs; packages/sim/src/recruit.ts recurringEotEffects (ancientXeroxPairs)' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-15 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCXEROX-03',
    title: 'Xerox × Ancient of War: Start of Combat, summon a copy of your highest Health minion',
    statement:
      'With the Ancient of War, at Start of Combat Xerox summons an exact copy (current combat stats, keywords, Ward and Rise state, gilding) of the highest-Health living friendly minion, ties to the left-most, beside it. A full board copies nothing. The copy is a combat body only: the run board is unchanged after the fight.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'war - Start of Combat: Summon a copy of your highest health minion' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts socCopyTopHealth; packages/core/src/combat/simulate.ts ancientXeroxSoc (Start of Combat)' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-16 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCXEROX-04',
    title: 'Xerox × Ancient of Genesis: Copy Machine gains another use',
    statement:
      "With the Ancient of Genesis, the pick banks one more Copy Machine use. Copy Machine is once per game, so this makes two uses for the game: once the once-per-game use is spent, the banked charge lets it fire again (no turn gate), and spends the charge. Picked after Copy Machine was already used, it is usable once more. The power prints the uses left and the button is ready while a charge is banked.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'genesis - Gain another charge of Copy Machine' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts copyMachineExtraCharge / ancientCopyCharges; packages/sim/src/reducer.ts heroPower chargeUse; packages/ui/src/StatusBar.tsx canHero' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-17 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCXEROX-05',
    title: 'Xerox × Ancient of Time: Start of Turn, get a copy of a minion you control',
    statement:
      'With the Ancient of Time, at Start of Turn Xerox gets an exact copy of a random friendly board minion (the seeded run stream) in hand, on its own Start of Turn beat (R-SOT-BEAT-01). An empty board or a full hand gets nothing. The triple check that runs as the Shop opens sees the copy.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'time - Start of Turn: Get a copy of a minion you control.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts sotCopyToHand / xeroxStartOfTurn' },
    ],
    currentBehaviour: 'Superseded in part 2026-12-11 by R-ANCXEROX-07: the copy is a plain copy, not an exact one. The timing, the random pick and the empty board / full hand cases still hold.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-12-11' },
  },
  {
    id: 'R-ANCXEROX-07',
    title: 'Xerox × Ancient of Time: the Start of Turn copy is a plain copy',
    statement:
      'With the Ancient of Time, the copy Xerox gets at Start of Turn is a PLAIN copy of the random board minion: the printed card, with none of its buffs or granted keywords, and never Gilded (the same grant every other "plain copy" uses, so run-wide card buffs still apply). It is not Copy Machine\'s exact copy. The offer and the power say "plain copy".',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11', quote: 'bug: xerox ancient of time should be get a basic copy, not an exact copy' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts xeroxStartOfTurn (grantMinionToHandOrBoard)' },
    ],
    currentBehaviour: 'Conforms (fixed 2026-12-11). Before the fix it pushed exactBoardCopy, so a buffed or Gilded carry was duplicated every turn.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-12-11' },
  },
  {
    id: 'R-ANCXEROX-06',
    title: 'Xerox × Ancient of Bonds: the copy and the original are bound; a triple breaks the bond',
    statement:
      "With the Ancient of Bonds, Copy Machine binds its copy and the original (run state, AncientsState.xeroxBond, so it survives save and restore). Whenever either gains stats, the other gains the same, the moment it happens (R-REALTIME-01): in the Shop through addBuff (the Sable Soulbind hook), in combat through ctx.buff matched on the run uid. Only gains mirror, one hop: the mirrored gain never mirrors back. A permanent combat gain mirrors once, at settle (the combat mirror never accrues Engraved carry-back). The bond breaks for good when either end is consumed into a triple, sold, destroyed in the Shop, or otherwise leaves the run; a combat death does not break it (the run board keeps both). The power prints who is bound, or that the bond is broken.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'bonds - The copy and the original are bound. Stats one gains, the other gains too.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Xerox Ancients)', quote: 'if this triples, the effect breaks' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts copyMachineBonds / ancientOnCopyMachine / ancientXeroxBondValidate; packages/sim/src/recruit.ts stampXeroxBond + addBuff; packages/core/src/combat/simulate.ts ancientXeroxBond' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsXerox.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: "R-ANCPASS3-02",
    title: "Priestess × Ancient of Time: Passaria costs 0 and resets when you pass a Shop spell",
    statement:
      "With the Ancient of Time, Passaria costs 0 Gold (the `power` override) and stays once per turn, but every Shop spell this run passes (any pass: the hand pass, an effect pass; never a reward token or a Ruby) makes a spent Passaria usable again that turn. The outbox entry carries `ancReset`, so a refused (refunded) spell pass takes the reset back. The power prints whether it is ready. It replaces \"Passaria can be used twice each turn\".",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use this (proposal: Passaria costs 0 and resets when you pass a Shop spell.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts passSpellResetsPassaria / ancientOnPassMade; packages/sim/src/duosPass.ts refundDuosPass (ancReset)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCPRIESTESS-05). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-03",
    title: "Priestess × Ancient of War: Start of Combat, +2/+2 per card you passed this GAME",
    statement:
      "With the Ancient of War, Start of Combat gives your minions +2/+2 for each card this run has passed this GAME (`ancientPassesThisGame`: every pass it made on any turn; never a team effect, a Magic Hat copy, or a pass that came back), not this turn. A combat buff. The power prints the live count and grant.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use the suggestion (You: count cards passed this game, not this turn.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientPassesThisGame / duosCombatMods (ancientSocBuffAll)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCPRIESTESS-03). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-04",
    title: "Priestess × Ancient of Bonds: every pass gives both left-most minions +10/+10",
    statement:
      "With the Ancient of Bonds, every pass gives your left-most minion and your teammate's left-most minion +10/+10 (was +4/+4), by the same channel as before; the receiver still clamps the payload to the printed pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use the suggestion (Mike: +10/+10 instead of +4/+4.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts passBuffsLeftmosts / passBondsCap" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCPRIESTESS-06). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-05",
    title: "Quillen × Ancient of Death: Echo minions Discovered from Archive are Gilded, and give a Triple Reward when played",
    statement:
      "With the Ancient of Death, an Echo minion taken from an Archive Discover arrives Gilded (`gildMinion`: doubled base stats, counted as a gild). Playing it gives its Triple Reward through the standing rule that every Gilded minion played from hand gives one. It no longer gains Rise.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use this, and they give Triple Rewards (proposal: Echo minions you Discover from Archive are Gilded.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveEchoGilded / ancientOnDiscoverTaken" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCQUILL-01). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-06",
    title: "Quillen × Ancient of Time: a full Archive Discovers twice",
    statement:
      "With the Ancient of Time, Archive stays an active power and every full Archive opens TWO Discovers of the archived types (each its own roll, the second queued), whatever the types. The old passive Start-of-Turn grant is gone.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use this (proposal: When Archive is full, Discover two minions of those types.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveDiscovers / ancientArchiveDiscovers" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCQUILL-05). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-07",
    title: "Rascal × Ancient of Bonds: the turn you use All In, minions cost 2 less and spells 1 less",
    statement:
      "With the Ancient of Bonds, using All In switches on a discount for the REST of that turn: Shop minions cost 2 Gold less and Shop spells 1 Gold less (the per-turn Gift channels `minionCostOffTurn` / `spellCostOffTurn`, floored at 0, cleared at the turn flip). Once per turn. Buys made earlier that turn are not refunded. The power prints when it is active. Spending Gold no longer buffs the edge minions.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use this (proposal: The turn you play All In, minions cost 2 less and spells cost 1 less.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts allInTurnDiscount / ancientAfterAllIn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCRASCAL-06). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-08",
    title: "Rascal × Ancient of Genesis: your Spend minions trigger twice",
    statement:
      "With the Ancient of Genesis, every board minion with a \"when you spend Gold\" effect (`on: goldSpent`) fires twice per threshold it crosses (`ancientSpendRepeats`, read by `applyGoldSpent`). All In pays as printed and no longer Discovers.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Change: your Spend minions trigger twice" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spendTriggersTwice / ancientSpendRepeats; packages/sim/src/recruit.ts applyGoldSpent" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCRASCAL-04). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-09",
    title: "Rayse × Ancient of Time: End of Turn, Empowering Vines improves by +2/+2",
    statement:
      "With the Ancient of Time, every End of Turn (its own beat, the recurring-entry key `ancientRayseEotRise` kept) adds +2/+2 to Empowering Vines' grant, permanently (`AncientsState.rayseVinesBonus`), so the fight that follows already uses it. The reducer folds it into the Hatchery channel Vines rides. The power prints the live grant. No Rise is handed out any more.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Change: End of Turn, your Empowering Vines buff improves by +2/+2" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotVinesImproves / ancientVinesBonus; packages/sim/src/reducer.ts questCombatMods (runeHatchery)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCRAYSE-05). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-10",
    title: "Rayse × Ancient of Genesis: the first 2 combat summons summon twice, only when there is room",
    statement:
      "With the Ancient of Genesis, a friendly combat summon makes its extra copy only when its side has a free slot right then (`ancientSummonExtraNeedsRoom`); a summon with no room makes no copy and does NOT use up one of the 2, so on a full board the copies land later once there is room. Lord of the Risen's Genesis is unaffected.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use the suggestion (You: only when you have room.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts summonsSummonExtra needsRoom; packages/core/src/combat/simulate.ts summonExtraFor" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCRAYSE-04). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-11",
    title: "Re-Pete × Ancient of Bonds: every Discover improves your spells +1/+1",
    statement:
      "With the Ancient of Bonds, every Discover pick taken (`takeDiscoverPick`: Shop, End of Turn, the after-combat grant) improves your spells +1/+1 (`spellBonus`). Second Hand copies the left-most hand card again. The power prints the total so far.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use this (proposal: When you Discover a card, your spell power improves by +1/+1.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts discoverImprovesSpells / ancientOnDiscoverAny; packages/sim/src/reducer.ts takeDiscoverPick" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCREPETE-06). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRepete.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-12",
    title: "Re-Pete × Ancient of War: playing a duplicate gives your other minions +4/+4",
    statement:
      "With the Ancient of War, playing a minion from hand while you control (board only) another minion of the same card (Gilded or plain) gives your OTHER minions +4/+4, permanently. Second Hand copies gain nothing extra any more. Combat has no play.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Change: playing a duplicate card gives your other minions +4/+4" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts duplicatePlayBuffsOthers / repeteOnPlay" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCREPETE-03). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRepete.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-13",
    title: "Robin × Ancient of Death: Avenge (3) gets a Buddy Buddy",
    statement:
      "With the Ancient of Death, Robin runs Gildmaster's Avenge primitive: every 3rd friendly death (one running count across the Shop and combat) gets a Buddy Buddy, in the Shop right then and mid-fight as a live toHand. The power counts down. Summons no longer gain per sale.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Change: Avenge (3): get a Buddy Buddy" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeGrantCard (robin.death)" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-16, supersedes R-ANCROBIN-01). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRobin.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-14",
    title: "Warden × Ancient of Time: your spells give your Ward minions +3 Attack",
    statement:
      "With the Ancient of Time, every spell you cast (Shop and combat, every spell counts) gives each friendly minion with Ward right then +3 Attack: permanently in the Shop, a combat buff in combat (`ancientSpellWardAttack`, labelled Aegis for the hero-power tendril). The End-of-Turn +5/+5 is gone. The +3 is a judgement call: the owner picked the idea with no number.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Yours: your spells give Ward minions Attack" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spellsGiveWardAttack / wardenOnSpellCast; packages/core/src/combat/simulate.ts ctx.castSpell" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCWARDEN-05). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsWarden.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-15",
    title: "Xerox × Ancient of Fortune: 3 Gold next turn for every pair on your board",
    statement:
      "With the Ancient of Fortune, End of Turn banks 3 Gold (was 4) for next turn for every pair on the board, by the same rule as before.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Use the suggestion (Mike: 3 Gold instead of 4.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pairsGoldNextTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCXEROX-02). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsXerox.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-16",
    title: "Xerox × Ancient of War: Start of Combat, a copy of your highest Health minion as soon as you have room",
    statement:
      "With the Ancient of War, Start of Combat copies the highest-Health living friendly minion (ties: the left-most) right away when there is room; on a full board the copy waits in the shared space queue and lands the moment a slot opens (R-SPACE-PENDING-01, Brackus x War's `landSummitCopy`).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Nothing happens; owner note: \"start of combat: when you have space, summon a copy of your highest health minion\"" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientXeroxSoc + spaceQueue" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCXEROX-03). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsXerox.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS3-17",
    title: "Xerox × Ancient of Genesis: Copy Machine gains another use, only one use each turn",
    statement:
      "With the Ancient of Genesis, Copy Machine still has two uses for the game, but only ONE use each turn: a banked charge cannot be spent the turn Copy Machine was already used (`AncientsState.xeroxUsedWave`, read by `ancientCopyChargeReady` in the reducer and the button). The power prints \"Used this turn.\" while a use is waiting.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pairing review, part 3)", quote: "Keep current; owner note: \"only 1 can be used per turn\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientCopyChargeReady / ancientOnCopyMachine; packages/sim/src/reducer.ts heroPower chargeUse; packages/ui/src/StatusBar.tsx" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16, supersedes R-ANCXEROX-04). Dev-only (Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsXerox.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-ANCTRADES-01',
    title: 'Tradesman × Ancient of Death: Avenge (3) gains a free Refresh, one count across Shop and combat',
    statement:
      "With the Ancient of Death, Tradesman has a hero Avenge (3) on ONE running count of friendly deaths across the Shop and combat (AncientsState.tradesDeaths, the Xerox Death convention). Every Shop death path ticks it once (a sale never); combat carries the count in and settle adds the fight's deaths. Every 3rd death banks a free Refresh (RunState.freeRolls, spent by the next roll at 0 Gold) the moment it happens: in combat through grantFreeRolls, the free-roll carry-back, so it is usable from the next Shop. Fury fires the combat half again. The power prints the countdown (live through a fight) and the banked free Refreshes, and the countdown takes the shared centre disc.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'Death - Avenge (3): Gain a free Refresh' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeFreeRefresh / ancientTradesShopDeath / ancientAfterCombat; packages/core/src/combat/simulate.ts ancientRefreshAvenge' },
    ],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCTRADES-02',
    title: 'Tradesman × Ancient of Fortune: the first minion bought from each Shop banks one free Refresh',
    statement:
      'With the Ancient of Fortune, the FIRST minion bought from each Shop (a normal buy, the Starform, a displaced body re-bought) adds one free Refresh to RunState.freeRolls, the same count the Refresh button shows. More buys from the same Shop add nothing; every new Shop (a Refresh of any kind, or the turn-start roll) can bank one again. Free Refreshes are spent by Refreshes as usual. The power text prints the live free-Refresh count and whether this Shop has banked yet. Spell buys, Discovers and generated cards do not count. A save from before 2026-12-02 that still carries the old pending 0-cost Refresh spends it once on its next Refresh.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'Fortune - When you buy a minion, gain a free Refresh' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients, owner rulings on PR #1905)', quote: 'All minion buys (as built)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Fortune change)', quote: "change tradesman's fortune ancient to 'when you buy a minion, your next refresh costs 0' this way it doesn't stack up multiple free refreshes." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (Frugal free Refresh bug)', quote: "i think it should just add a tick of a free refresh. the biggest thing is that it doesnt add multiple stacks for minions bought in a shop, it's a max of 1 free refresh per shop with a minion purchase" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts buyNextRefreshFree / ancientTradesBuy / ancientTradesNewShop (tradesBuyBankedThisShop); packages/sim/src/reducer.ts rollTavern + roll branch' },
    ],
    currentBehaviour: 'Conforms since 2026-12-02 (fix/frugal-free-refresh-stack). Was (2026-10-02): a separate pending "next Refresh costs 0" that never showed on the free-refresh count, so a banked free Refresh did not tick down when it was used.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-ANCTRADES-03',
    title: 'Tradesman × Ancient of War: your minions have "Rally: gain 1 Gold next turn"',
    statement:
      'With the Ancient of War, every friendly minion (board and hand, every arrival path, swept at the applyRuneGrafts chokepoint) carries the Rally keyword and a grafted rallyGoldNextTurn (grantedEffects, so it rides into combat, snapshots and replays); bodies summoned in combat get it too (QuestCombatMods.ancientRallyGold). Every Rally trigger banks 1 Gold for next turn, uncapped: a swing, each Rally multiplier repeat, a free or Shop Rally. Combat banks through the bonus-Gold carry-back; the Shop through bonusEmbersNextTurn. A Gilded minion gives the same 1 Gold (a hero-granted graft, the rune-graft rule; owner ruling: always 1). The power prints the Gold banked for next turn, live through a fight.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'War - Your minions gain Rally: Gain 1g next turn' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts rallyGoldNextTurn; packages/core/src/effects/factories.ts + packages/sim/src/recruit.ts rallyGoldNextTurn; packages/sim/src/recruit.ts applyRuneGrafts' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients, owner rulings on PR #1905)', quote: 'Always 1 (as built)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCTRADES-04',
    title: 'Tradesman × Ancient of Genesis: every 2 Refreshes casts Lasso',
    statement:
      "With the Ancient of Genesis, every Shop Refresh (paid, free, or a power's; never the turn-start roll) ticks a running count since the pick (AncientsState.tradesRefreshes, across turns). Every 2nd casts Lasso through castSpell, the real Shop cast pipeline (spell counters, spell watchers, Lassoing), right after the new row is rolled, so it steals from the fresh Shop. Its lasso beam leaves the hero power. The power prints the Refreshes still needed.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'Genesis - Every 2 Refreshes, cast Lasso.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts refreshesCastSpell / ancientAfterRefresh; packages/sim/src/reducer.ts refreshTavern' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients, owner rulings on PR #1905)', quote: 'Yes, every refresh (as built)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCTRADES-05',
    title: 'Tradesman × Ancient of Time: End of Turn, the Shop upgrade costs 3 less',
    statement:
      "With the Ancient of Time, End of Turn (a virtual recurring entry, ancientTradesUpgrade, so End-of-Turn repeats and replays follow the one rule) knocks 3 off the FINAL upgrade price, Frugal's +1 surcharge included, down to 0: the running upgrade cost goes first (the Shopkeep mechanism, floored at CONFIG.upgradeCostFloor), and what is left over eats into the surcharge for the current tier (AncientsState.tradesSurchargeOff, capped at the surcharge, ignored once the tier changes, so the next tier pays the full +1 again). upgradeCostOf folds it in, so the button, the bots and the charge agree. The price never goes below 0. The power prints the live upgrade price.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'Time - End of Turn: Reduce the cost of upgrading the Shop by 3.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotUpgradeDiscount / ancientRunTradesUpgrade; packages/sim/src/recruit.ts recurringEotEffects' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients, owner rulings on PR #1905)', quote: 'Yes, down to 0' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCTRADES-06',
    title: 'Tradesman × Ancient of Bonds: every Refresh makes the Shop upgrade cost 1 less',
    statement:
      "With the Ancient of Bonds, every Shop Refresh (paid, free, or a power's; never the turn-start roll) knocks 1 off the FINAL upgrade price, Frugal's +1 surcharge included, down to 0, the moment it happens: the running cost first (floored at CONFIG.upgradeCostFloor), then the surcharge for the current tier (AncientsState.tradesSurchargeOff, the same channel as Time). The price never goes below 0. The power prints the live upgrade price.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients)', quote: 'Bonds - Refreshing the shop reduces the cost of upgrading the Shop by 1.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts refreshUpgradeDiscount / ancientAfterRefresh; packages/sim/src/reducer.ts refreshTavern' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Tradesman Ancients, owner rulings on PR #1905)', quote: 'Yes, down to 0' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsTradesman.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-01',
    title: 'Soren × Ancient of Death: the Echo Reclaim triggers fires an extra time',
    statement:
      "With the Ancient of Death, the Echo that Reclaim's Start-of-Combat destroy triggers fires one more time. The extra fire goes through the shared Echo-multiplier fold (playerEchoExtras), scoped to the Reclaimed body only, so every Echo watcher and the Echo tally hear each fire. Any other death in the fight, including the returned copy's own later death, is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'death - Echoes triggered by Reclaim trigger an additional time.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimEchoExtra; packages/core/src/combat/simulate.ts ancientReclaim.echoExtra in playerEchoExtras (reclaimEchoUid)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-02',
    title: 'Soren × Ancient of Fortune: Reclaim resolves in the Shop and gains 5 Gold; no room means an overflow and the copy is lost',
    statement:
      "With the Ancient of Fortune, Reclaim no longer marks a minion for Start of Combat. Using it destroys the minion in the Shop right away as a true death (no Rise or Rebirth return, as combat Reclaim forces; its Echo fires where it stood), then an exact copy of the body it had (Copy Machine's exact copy) returns to its slot, to the right of anything its Echo summoned there, as a summon (the on-summon watchers fire). If the board is full after the Echo, it is an overflow (the summon-overflow watchers fire) and the copy is lost: never sent to hand. Each use gains 5 Gold immediately. Still free and once per turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'fortune - Reclaim works in Recruit phase instead. Gain 5g when it is used.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: "it'd be an 'overflow' technically, but if no room then it is lost" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientShopReclaim / ancientReclaimInShop; packages/sim/src/reducer.ts resummon branch' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-17 by R-ANCFORT-SOREN-01 (the pairing changed). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-03',
    title: 'Soren × Ancient of War: Reclaimed copies gain +X/+X for that fight; X starts at 10 and improves by 10 every Start of Turn',
    statement:
      'With the Ancient of War, each copy Reclaim returns in combat gains +X/+X the moment it lands, through the normal combat buff, so it lasts that fight only and Engraved (or anything else that keeps combat gains) carries it back. X is 10 at the pick and improves by +10/+10 every Start of Turn (the Improve-this convention: grow by the printed amount), stored on the run (AncientsState.sorenWarGain). The power prints the live X.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'war - Reclaimed minions gain +10/+10 on re-summon. Start of Turn: Improve this.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'fight only, but engraving etc would carry it back' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimGainImproves / ancientReclaimGain / sorenStartOfTurn; packages/core/src/combat/simulate.ts flushResummons reclaim.gain' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-04',
    title: 'Soren × Ancient of Genesis: Reclaim also gives a plain copy of its target to hand, locked for 3 turns',
    statement:
      'With the Ancient of Genesis, Reclaim still marks its target as normal and also puts a plain copy (the printed card, never Gilded) in your hand, locked for 3 turns through the hand-card wave lock (lockedUntilWave = this turn + 3): it cannot be played this turn or the next two, and the padlock shows the turns left. A full hand gets no copy, and it never goes to the board.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'genesis - Reclaim grants a plain copy of the minion you target, but it is locked for 3 turns.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimCopyLocked / ancientAfterReclaimMark; packages/ui/src/Recruit.tsx wave-lock label' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-05',
    title: 'Soren × Ancient of Time: Reclaim resummons two copies',
    statement:
      "With the Ancient of Time, Reclaim's Start-of-Combat destroy queues two copies of the body instead of one. Each waits for room on its own, the native Reclaim rule, so a full board holds the second back until a friendly death frees a slot. Only the first copy is linked to the run card (sourceUid), so carry-backs never reach it twice.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'time - Reclaim summons twice.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimSummonsTwice; packages/core/src/combat/simulate.ts Reclaim Start-of-Combat loop (ancientReclaim.copies)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCSOREN-06',
    title: 'Soren × Ancient of Bonds: when a Reclaimed copy returns, the minions next to it gain its Attack for that fight',
    statement:
      'With the Ancient of Bonds, the moment a Reclaimed copy lands in combat, its living neighbours gain Attack equal to its Attack, through the normal combat buff: that fight only, kept by Engraved like every combat gain. No neighbour, no grant.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'bonds - When the reclaimed minion summons, grant its attack to adjacent minions.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Soren Ancients)', quote: 'That fight only' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimBondsAdjacent; packages/core/src/combat/simulate.ts flushResummons reclaim.bonds' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-01',
    title: 'Robin × Ancient of Death: summoned minions gain +3/+2 for every Spoils count (sale) this turn, in the Shop and in combat',
    statement:
      "With the Ancient of Death, every friendly minion summoned gains +3/+2 for each minion sold this turn (a Spoils count is one sale). Shop: a play from hand or a token summon gains it permanently, after the card auras. Combat: every friendly summon (a token, a Rise, a resummon) gains the turn's amount as a combat buff. The count resets each turn; the power prints the live count and gain.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'death - Summoned minions gain +3/+2 for every count of Spoils this turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts summonGainPerSpoils / ancientOnShopSummon / robinSpoilsThisTurn; packages/core/src/combat/simulate.ts summonEntryEffects ancientSummonGain' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-13 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-02',
    title: 'Robin × Ancient of Fortune: every 2nd minion sold banks a free Refresh right then',
    statement:
      'With the Ancient of Fortune, one running count of sales (every sale path: the manual sale and the spells that sell) banks a free Refresh (the free-roll bank) on every 2nd sale, immediately. The power prints the sales left.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'fortune - Every 2 minions sold also grants a free refresh.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts sellsGrantFreeRefresh / ancientOnRobinSale; packages/sim/src/recruit.ts bankSpoils' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-03',
    title: 'Robin × Ancient of War: each sale gives the left-most minion +2/+3, permanently, right then',
    statement:
      'With the Ancient of War, every minion sold (board or hand) gives the left-most board minion, read after the sale, +2/+3 permanently. An empty board gets nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'war - Give your left-most minion +2/+3 every time you sell a minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts saleBuffsLeftmost / ancientOnRobinSale' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-04',
    title: 'Robin × Ancient of Genesis: every 7th sale gives a plain copy of one of the seven sold',
    statement:
      'With the Ancient of Genesis, every 7th sale (a running window since the last payout) gives a plain copy (base stats, never Gilded) of one of the minions sold in that window, picked with the seeded run RNG, hand first, the board when the hand is full. It repeats every 7 sales; the power prints the sales left.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'genesis - When you sell 7 minions, get a copy of one of them.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts sellsGetCopy / ancientOnRobinSale' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-05',
    title: 'Robin × Ancient of Time: End of Turn, +1 max Gold, permanently',
    statement:
      'With the Ancient of Time, every End of Turn raises max Gold by 1 through the permanent above-cap channel (maxGoldBonus), with no ceiling. It is a virtual recurring End-of-Turn entry, so it gets its own beat and follows End-of-Turn repeats. The power prints the total so far.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'time - End of Turn: Increase your max gold by 1' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotMaxGold / ancientRunRobinMaxGold; packages/sim/src/recruit.ts recurringEotEffects (ancientRobinMaxGold)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCROBIN-06',
    title: 'Robin × Ancient of Bonds: a sale marks its type; the next minion of that type bought costs 2 Gold',
    statement:
      'With the Ancient of Bonds, selling a minion marks its type (each of a dual-type minion\'s types; an All-types minion marks "any type"; a typeless minion marks nothing). One mark per type, kept across turns until used. The next minion bought of a marked type is priced at most 2 Gold (other discounts still apply on top), shown on the cost coin, and the buy spends that mark.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Robin Ancients)', quote: 'bonds - Selling a minion makes the next of its tribe cost 2g.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts saleDiscountsTribe / ancientRobinBondsPrice / ancientSpendRobinBonds; packages/sim/src/reducer.ts offerBuyPrice' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRobin.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCREPETE-01',
    title: 'Re-Pete × Ancient of Death: when a combat ends, get a plain copy of the last friendly minion that died in it',
    statement:
      "With the Ancient of Death, Re-Pete gets a plain copy of the last FRIENDLY minion that died in each combat (a body that then Rose or Rebirthed still died). The combat's avenge bus remembers the last death; as the fight ends the copy flies to hand (a live toHand, carried home like every combat hand grant). No friendly death: nothing. A full hand: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'death - Get a copy of the last minion that died in combat' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'Yours only (as built)' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts combatLastDeathCopy; packages/core/src/combat/simulate.ts ancientLastDeathCopy (avenge bus + end of fight)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCREPETE-02',
    title: 'Re-Pete × Ancient of Fortune: every 6th card bought opens a Discover of those 6 cards (spells too), the pick locked for 1 turn',
    statement:
      "With the Ancient of Fortune, every card bought counts (minions, spells, the Starform) on one running count since the pick. Every 6th buy opens a Discover of up to 3 distinct cards from those 6, spells offered too (the Starform is never offered). The pick goes to hand with lockedUntilWave = next turn: unplayable (a spell uncastable) and padlocked until then. The power prints the buys left.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'fortune - When you buy 6 cards, discover one of them. It\'s locked in your hand for 1 turn.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'Offer spells too' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts buysDiscoverLocked / ancientOnBuy; packages/sim/src/recruit.ts openDiscover pool spells + lockWave; packages/sim/src/reducer.ts post-buy ancientOnBuy' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCREPETE-03',
    title: 'Re-Pete × Ancient of War: Second Hand\'s minion copies gain +X/+X (X starts at 10, +10 per trigger)',
    statement:
      "With the Ancient of War, every minion Second Hand makes (Wishbone's extra copies included) gains the CURRENT +X/+X permanently, then X improves by +10, once per trigger. X starts at 10, so the first trigger gives +10/+10 and the next +20/+20. A spell copy gains nothing, but its trigger still improves X. The power prints X live.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'war - Copied cards gain +10/+10. Improve this every time Second Hand triggers.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts secondHandBuffImproves / ancientAfterSecondHand / repeteWarGain' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-12 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCREPETE-04',
    title: 'Re-Pete × Ancient of Genesis: Second Hand makes exact copies',
    statement:
      "With the Ancient of Genesis, Second Hand's copy is EXACT (exactBoardCopy: current stats, the buff breakdown, keywords, gilding) under a fresh uid, instead of a plain base-stat copy.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'genesis - Copied minions are now exact copies' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts secondHandExact / ancientSecondHandExactCopy' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCREPETE-05',
    title: 'Re-Pete × Ancient of Time: Second Hand triggers at the end of every 2nd turn instead of every 3rd',
    statement:
      "Natively Second Hand fires at the End of Turn on turns 3, 6, 9 (wave % 3 === 0). With the Ancient of Time it fires on turns 2, 4, 6 (wave % 2 === 0). The power prints the next trigger turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'time - second hand triggers every 2 turns instead' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts secondHandEvery / ancientSecondHandEvery / ancientSecondHandDue; packages/sim/src/reducer.ts endRecruitTurn' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02; re-verified 2026-12-02 over turns 1 to 12 of the real reducer: fires at the End of turns 2, 4, 6, 8, 10, 12). The countdown display is R-ANCREPETE-07. Dev-only (the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-ANCREPETE-07',
    title: 'Second Hand\'s countdown badge, its "Next:" tooltip and its armed glow all read the engine\'s one cadence',
    statement:
      "Second Hand fires at the End of every turn where wave % every === 0 (every = 3, or 2 with the Ancient of Time). One countdown (ancientSecondHandCountdown) feeds every surface: the portrait badge, the Time tooltip's \"Next:\" and the armed glow. In the Shop a due turn reads \"now\" and the tooltip says \"Next: end of this turn\"; otherwise the badge reads \"Nt\" and the tooltip names the turn N turns ahead. Once the turn has ended (the fight and its replay, before wave advances) that turn's trigger is spent, so the count runs from the next turn. The turn the text names is the engine's wave, the same number the HUD shows as the turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (Re-Pete Time bug)', quote: "can you look at re-pete's time ancient and make sure it works and shows correctly? it is wrong" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientSecondHandCountdown / ancientSecondHandDue; packages/ui/src/StatusBar.tsx heroPowerTallyOf secondHand; packages/sim/src/powerArmed.ts secondHand' },
    ],
    currentBehaviour: 'Conforms (fixed 2026-12-02). Before: the badge was hard-coded to every 3rd turn, so with the Ancient of Time it read "now" on turn 9 while the tooltip said "Next: turn 10", and "2t" on turn 10, the turn it fired. The engine was right; only the badge was wrong.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts', 'packages/ui/src/repeteSecondHandBadge.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-ANCREPETE-08',
    title: 'Second Hand is an End of Turn effect: Chronos repeats it (x2, Gilded x3, best one only)',
    statement:
      "When Second Hand fires it repeats by endOfTurnRepeats, the same count every End of Turn effect uses: Chronos makes it fire twice (2 plain copies), Gilded Chronos three times (3), two Chronos still twice (the best one counts, no stacking), and Chrono Staff / Parliament of Flame add theirs. The multiplier is applied once, at Second Hand's fire site in the reducer's End-of-Turn tail (applyEndOfTurn never runs it). Each repeat is its own beat and counts as one End-of-Turn trigger. Wishbone still doubles each fire. Chronos never makes it fire on a turn it is not due, and the countdown is unchanged. With or without an Ancient.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (Re-Pete Time bug)', quote: 'chronos didnt trigger the extra hero power proc here - please fix that' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts endRecruitTurn Second Hand (endOfTurnRepeats); packages/sim/src/recruit.ts endOfTurnRepeats' },
    ],
    currentBehaviour: 'Conforms (fixed 2026-12-02). Before: Second Hand fired once whatever Chronos said, because it resolves after applyEndOfTurn and never read the End-of-Turn repeat count. The Ancient pass-2 End-of-Turn entry (Juggler × Time, Mimic × War) already ran inside the Chronos loop and was not affected. Owner 2026-12-02 ("yes it all end of turn effects") widened this to every End of Turn effect: see R-CHRONOS-ALL-EOT-01 (Tempest, Coffers and Shopkeep fixed alongside).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-ANCREPETE-06',
    title: 'Re-Pete × Ancient of Bonds: Second Hand copies the left-most and right-most board minions instead of the left-most hand card',
    statement:
      "With the Ancient of Bonds, Second Hand copies the left-most AND right-most BOARD minions (plain copies) instead of the left-most hand card. A single minion is both ends: one copy. An empty board: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Re-Pete Ancients)', quote: 'bonds - Second hand copies the Left and Right-most minions on board instead.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts secondHandEdges / ancientSecondHandSources' },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-11 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRepete.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-01',
    title: 'Gorr × Ancient of Death: Avenge (6) on one running count across Shop and combat gets a plain copy of a minion bought last turn',
    statement:
      "With the Ancient of Death, Gorr has a hero Avenge (6) on ONE running count of friendly deaths across the Shop and combat (the Xerox Death shape: carried into each fight, advanced at settle by the fight's deaths). Each fire gets a plain copy of a random minion bought LAST turn (the bodied minion buys of wave - 1; the Starform is never one) to hand, mid-fight as a live toHand in combat. Nothing bought last turn: nothing (the count still moves). Fury fires it again in combat. The power and the shared Avenge disc print the deaths left, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'death - Avenge (6): Get a copy of a minion you bought last turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeCopyLastTurnBuy / ancientGorrShopDeath / gorrBuys; packages/core/src/combat/simulate.ts ancientGorrAvenge' },
    ],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-02',
    title: 'Gorr × Ancient of Fortune: the first minion bought each turn is free',
    statement:
      "With the Ancient of Fortune, while no minion has been bought yet this turn (the Starform and a held minion count as minion buys), the next minion offer is free through offerBuyPrice's freeBuy, so the Shop coin, the bots and the charge agree. It shares the one-freebie-per-turn marker with the Freedom rift and First Pick. Spells are never free and do not use it up. A held (displaced) minion keeps its own fixed price.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'fortune - The first minion you buy each turn is free.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts firstMinionFree / ancientGorrFirstFree; packages/sim/src/reducer.ts offerBuyPrice' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-03',
    title: 'Gorr × Ancient of War: a repeating hero Pummel (200) sends a plain copy of a random living friendly minion to hand per 200 damage',
    statement:
      "With the Ancient of War, every hit a friendly minion lands in combat adds to a hero-level Pummel tally (Albus' tally: lifetime, carried across fights, Heavy Hand's share). Every multiple of 200 crossed sends a plain copy of a random LIVING friendly minion to hand, mid-fight (a live toHand). It repeats with no once-per-combat cap. The power prints the progress, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'war - pummel (200): get a copy of a minion in your warband.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts pummelCopyWarband; packages/core/src/combat/simulate.ts noteAncientPummel ancientPummelCopy' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-09 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-04',
    title: 'Gorr × Ancient of Genesis: the first minion bought each turn also gives a plain copy to hand',
    statement:
      "With the Ancient of Genesis, the first minion bought each turn also puts a plain copy of it in hand (hand full: none). The copy is not a buy, so it does not feed Four Peat. A spell bought first does not use it up. The Starform as the first minion buy uses it up and gives nothing (it has no body). Fortune and Genesis never combine: a run picks one Ancient.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'genesis - get a second copy of the first minion you buy each turn' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts firstBuyExtraCopy / gorrOnBuy' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-05',
    title: 'Gorr × Ancient of Time: End of Turn, a plain copy of a random minion bought this turn',
    statement:
      "With the Ancient of Time, at the End of Turn (a virtual recurring End-of-Turn entry, ancientGorrEotCopy, on its own beat) Gorr gets a plain copy of a random minion bought this turn, seeded. No minion bought: nothing. The power prints this turn's minion buys.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'time - End of Turn: Get a random copy of a minion you bought this turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotCopyThisTurnBuy / ancientRunGorrEotCopy; packages/sim/src/recruit.ts recurringEotEffects' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-10 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-ANCGORR-06',
    title: 'Gorr × Ancient of Bonds: every 3rd card bought gives the minions among those 3 +X/+X (X starts at 5, +5 per payout)',
    statement:
      "With the Ancient of Bonds, every card bought counts (spells and the Starform too) on one running count. Every 3rd buy gives the MINIONS among those 3 buys +X/+X permanently, wherever they are now (hand or board). Spells, the Starform, and a body that was sold or consumed get nothing. A buy that completed a triple pays the golden. X starts at 5 and improves +5 after each payout; the power prints X and the buys left.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-02 (Gorr Ancients)', quote: 'bonds - When you buy 3 cards, give them +2/+2 and improve this.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts buysBuffImproves / gorrOnBuy / gorrBondsGain' },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "gorr: armor to 25 and ancient of bonds to +5/+5 from +2/+2, improves by 5/5" },
    ],
    currentBehaviour: '+5/+5 improving by 5 since 2026-12-30 (was 2). Conforms (built 2026-10-02). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorr.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCBRAUM-01',
    title: 'Braum × Ancient of Death: Investment turns passive; every 16 friendly deaths (Shop and combat, one count) get a random Gilded minion',
    statement:
      "With the Ancient of Death, Investment can no longer be used. One running count of friendly deaths across the Shop and combat pays a random Gilded minion (Investment's own payout: up to your Shop tier) on every 16th death, repeating. In combat it flies to hand the moment the 16th minion dies and arrives Gilded. It is not an Avenge, so Fury does not repeat it. The power prints the deaths still needed, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Braum Ancients)', quote: 'Death: Investment becomes: When 16 friendly minions die, get a random Gilded minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts deathsGetGildedMinion / ancientBramShopDeath / bramGildedPayout; packages/core/src/combat/simulate.ts ancientBramDeaths; packages/sim/src/reducer.ts handGilds' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). Repeating and not-an-Avenge are judgement calls flagged for the owner in the PR.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBraum.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCBRAUM-02',
    title: 'Braum × Ancient of Fortune: Investment costs 0 Gold; every Triple Reward you get also gains 3 Gold',
    statement:
      'With the Ancient of Fortune, Investment costs 0 Gold and still banks one count per use (4 uses pay out, once per turn). Every Triple Reward you get (a Gilded play, Keshi, a fortress reward; each extra from Corrupted Tome too) gains 3 Gold right then. A reward the hand cap drops pays nothing. The power prints the Gold Triple Rewards have given.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Braum Ancients)', quote: 'Fortune: Investment is free. Triple rewards also grant 3 gold.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts tripleRewardGold / ancientOnTripleReward; packages/sim/src/reducer.ts grantGoldenDiscover' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). "On get, not on cast" is a judgement call flagged for the owner in the PR.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBraum.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCBRAUM-04',
    title: "Braum × Ancient of Genesis: Investment's payout is a Discover of a Gilded minion from exactly your current tier",
    statement:
      'With the Ancient of Genesis, the 4th investment opens a Discover of minions of exactly your current Shop tier instead of a random one; the pick arrives Gilded. The bank and its cost are unchanged. The power prints the tier.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Braum Ancients)', quote: 'Genesis: Discover the minion from Investment. It is always of your current tier.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts investmentDiscoverCurrentTier / ancientRunInvestmentGenesis; packages/sim/src/reducer.ts investment branch' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBraum.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCBRAUM-05',
    title: 'Braum × Ancient of Time: Investment becomes a once-per-game Discover of a Tier 5 minion; every Start of Turn after, a plain copy of it',
    statement:
      'With the Ancient of Time, Investment (still 1 Gold) becomes: Discover a Tier 5 minion, once per game. The minion picked from that Discover is remembered, and every Start of Turn after you get a plain copy of it in hand (a full hand gets none that turn). No other Discover is ever the remembered minion. The power prints the minion it copies.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Braum Ancients)', quote: 'Time: Investment becomes: Discover a Tier 5 minion. Start of Turn: Get another copy.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts investmentDiscoverTierCopies / ancientRunInvestmentTime / ancientOnDiscoverPick / bramStartOfTurn' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). Once per game, still 1 Gold, and a copy every Start of Turn forever are judgement calls flagged for the owner in the PR.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBraum.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-LUCKYSEAT-01',
    title: 'Ayse: every Enchanted card bought counts toward Lucky Seat, from every buy path (the right-hand spell slot included)',
    statement:
      'Buying an Enchanted card advances Lucky Seat by one, whichever way it was bought: a minion from the Shop row, a spell offered in the row, a restored (held) minion, the Starform, and a spell bought from the right-hand spell slot. The 2nd (the 3rd until 2026-12-30) pays the queued reward and resets the count. A card that is not Enchanted never counts.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (owner ruling on the spell-slot fix shipped in #1953)', quote: 'keep the lucky seat fix' },
      { kind: 'fix-pr', ref: '#1953 feat(sim,ui): Ayse\'s Ancient synergy + Lucky Seat counts the spell slot: packages/sim/src/reducer.ts (spell-slot buy -> ciaBuyEnchanted)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'Time: End of Turn: Give your minions +3/+3 for every Enchanted card purchased this turn.' },
      { kind: 'card-text', ref: 'packages/sim/src/heroes.ts (cia, Lucky Seat)', quote: 'Buy **2** Enchanted cards for a reward.' },
      { kind: 'card-text', ref: 'packages/ui/src/patchNotes.ts (Ayse, 2026-08-22)', quote: 'Spells can now be enchanted too.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts buy (spell slot) -> ciaBuyEnchanted; packages/sim/src/shop.ts rollCiaEnchants (the slot rolls for the mark)' },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "ayse: armor to 18, hero power only requires 2, was 3" },
    ],
    currentBehaviour: 'Needs 2 since 2026-12-30 (`LUCKY_SEAT_NEED`). Conforms, FIXED 2026-10-06: since the slot started rolling for the mark (2026-08-22) an Enchanted slot spell could be bought but never counted, because the slot was the one buy path without the Lucky Seat call.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCAYSE-01',
    title: 'Ayse × Ancient of Death: every Echo card in the Shop is Enchanted',
    statement:
      'With the Ancient of Death, every Shop offer that prints an Echo wears the Enchanted mark, however it reached the Shop (a refresh, a frozen carry-over, a Discover or Restock into the Shop, or the moment the Ancient is picked). It is checked after every action, so it is always marked before it can be bought, and buying it counts toward Lucky Seat. A friend-death watcher that prints no Echo is not an Echo card. The normal random enchant roll is unchanged.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'Death: Echo cards are always enchanted.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts echoAlwaysEnchanted / ancientSyncEchoEnchants; packages/sim/src/reducer.ts reduce (the every-action sync block)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCAYSE-02',
    title: 'Ayse × Ancient of Fortune: Enchanted cards cost 2 Gold',
    statement:
      'With the Ancient of Fortune, an Enchanted card is priced at most 2 Gold (never raised: a cheaper card keeps its own price), minions and spells alike, from the Shop row and the spell slot. Other discounts still apply on top. The cost coin, the bots and the charge read the same price. A restored (held) minion keeps its own fixed price.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'Fortune: Enchanted cards cost 2g' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts enchantedCost / ancientEnchantedPrice / ancientEnchantedSpellCut; packages/sim/src/reducer.ts offerBuyPrice + both spell buy paths' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCAYSE-03',
    title: 'Ayse × Ancient of War: an Enchanted minion bought gains +X/+X (X starts at 3, +3 per trigger, kept across turns)',
    statement:
      'With the Ancient of War, every Enchanted minion bought gains +X/+X permanently as it lands (when the buy completes a triple, the golden gains it). X starts at 3 and improves by 3 after each trigger, across turns. An Enchanted spell or the Starform has no body: no gain and no improve. The power prints the live X.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'War: When you buy an Enchanted minion, give it +3/+3 and improve this.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts enchantedBuyBuffImproves / ancientOnEnchantedBuy / ayseWarGain' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCAYSE-04',
    title: 'Ayse × Ancient of Genesis: completing Lucky Seat gets a plain copy of one of the Enchanted minions bought for it',
    statement:
      'With the Ancient of Genesis, the buy that completes Lucky Seat (its 2nd Enchanted card) also gets a plain copy of a random minion among the Enchanted cards bought in that cycle, picked with the seeded run RNG, hand first, the board when the hand is full. Spells and the Starform are never copied; a cycle with no minion gets nothing. Each extra Lucky Seat trigger (Wishbone) gets one more copy, picked again.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'Genesis: When you complete Lucky Seat, get a copy of one of the minions purchased.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts luckySeatCopyPurchased / ancientOnEnchantedBuy / ayseWindow' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCAYSE-05',
    title: 'Ayse × Ancient of Time: End of Turn, your minions gain +3/+3 for every Enchanted card bought this turn',
    statement:
      'With the Ancient of Time, every Enchanted card bought this turn counts (minions, spells from the row or the slot, the Starform), including buys made earlier in the turn the Ancient was picked. At End of Turn every board minion gains +3/+3 per card, permanently, one step per card. It is a virtual recurring End-of-Turn entry, so it gets its own beat and follows End-of-Turn repeats. The count resets each turn; the power prints the count and the grant it gives right now.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Ayse Ancients)', quote: 'Time: End of Turn: Give your minions +3/+3 for every Enchanted card purchased this turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotBuffPerEnchantedBuy / ancientRunAyseTime / ayseBuys; packages/sim/src/recruit.ts recurringEotEffects (ancientAyseTime)' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCDARAH-01',
    title: 'Darah × Ancient of Death: Swapping a minion with an Echo fires its Echo first',
    statement:
      'With the Ancient of Death, when Swap targets a friendly minion that has an Echo, that Echo fires in the Shop (the Shop Echo ritual: Echo multipliers and the Echo tally apply) while the minion is still on the board, then the swap happens. Its summons stay on the board. A swap that cannot happen (no Shop minion, a Gilded target) does nothing at all, the Echo included, and the power stays ready.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Darah Ancients)', quote: 'Death: Swapping an Echo minion triggers its effect first.' },
      { kind: 'code', ref: "packages/sim/src/ancients.ts swapEchoFirst / ancientBeforeSwap; packages/sim/src/reducer.ts heroPower 'displace' branch" },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). "Its effect" read as its Echo, fired once: pending owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsDarah.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCDARAH-07',
    title: 'Darah × Ancient of Fortune: the minion Swap sends to the Shop is free to buy back',
    statement:
      "With the Ancient of Fortune, the friendly minion Swap sends to the Shop (a held offer) costs 0 Gold to buy back, intact (owner 2026-12-06, back from 2 Gold set on 2026-11-19). 0 is the buy-back BASE, never above the flat held buy-back price; since 2026-12-03 (R-SWAP-BUY-01) the rule-based discounts you hold apply on top of it, the offer-stamped ones never. The price is one function (offerBuyPrice) shared by the buy and the Shop's cost coin, so the shown price is the charged price; it can be bought back with 0 Gold. The mark rides the held offer, so freeze and refresh behave as before.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-19 (Darah Ancients)', quote: 'costs 2g instead of 0g' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06', quote: "change darah's ancient of fortune back to the swapped minion is free instead of 2g" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts swapFree (price) / ancientAfterSwap / ancientSwapBuyBackPrice; packages/sim/src/reducer.ts heldOfferPrice; packages/ui/src/Recruit.tsx shop cost coin' },
    ],
    currentBehaviour: 'Conforms (built 2026-11-19 at 2 Gold; free again from 2026-12-06). Supersedes R-ANCDARAH-02.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsDarah.test.ts'], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: 'R-ANCDARAH-04',
    title: 'Darah × Ancient of Genesis: Swap also gives a plain copy of the minion it brings in',
    statement:
      'With the Ancient of Genesis, every Swap also gives a plain copy of the Shop minion it brought onto the board, hand first, the board when the hand is full. The copy can complete a triple.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Darah Ancients)', quote: 'Genesis: Swap grants a copy of the minion swapped with.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts swapCopyIncoming / ancientAfterSwap' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only. "The minion swapped with" read as the Shop minion brought in, copy PLAIN: pending owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsDarah.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCDARAH-06',
    title: "Darah × Ancient of Bonds: the two minions Swap trades gain each other's stats",
    statement:
      "With the Ancient of Bonds, after a Swap the minion brought onto the board gains the Attack and Health of the minion sent away, and the minion sent away (held in the Shop, kept when bought back) gains the Attack and Health of the one brought in. Both read their stats before either gain, and the gains are added, not exchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Darah Ancients)', quote: 'Bonds: Swapped minions gain each others stats.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts swapExchangeStats / ancientAfterSwap' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only. Added (not exchanged): pending owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsDarah.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-01',
    title: 'Nadja × Ancient of Death: Goldspring turns passive; Avenge (6) on one running count across Shop and combat gives +1 max Gold',
    statement:
      "With the Ancient of Death, Nadja's Goldspring becomes passive (a click does nothing and spends nothing). It is a hero Avenge (6) on ONE running count of friendly deaths across the Shop and combat (carried into each fight, advanced at settle by the fight's deaths). Each fire gives +1 max Gold, permanently (the maxGoldBonus channel: above the natural cap, no ceiling): a Shop death pays right then; a combat fire shows a +1 max Gold float the moment it happens and pays at settle. Fury fires the combat half again. The power and the shared Avenge disc print the deaths left and the max Gold given so far, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'Death: Goldspring becomes: Avenge (6): Gain 1 max gold.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts avengeMaxGold / ancientNadjaShopDeath / ancientAfterCombat; packages/core/src/combat/simulate.ts ancientMaxGoldAvenge' },
    ],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). The "no cap" and "Shop deaths count" readings await owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-02',
    title: 'Nadja × Ancient of Fortune: Goldspring costs 2 Gold and can be used twice each turn',
    statement:
      'With the Ancient of Fortune, Goldspring costs 2 Gold and can be used twice each turn (a per-turn budget that refills every turn); each use gives its own +1 max Gold. A third use in a turn is refused. The power prints the uses left this turn.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'Fortune: Goldspring can be used twice per turn and costs 2 gold.' },
      { kind: 'code', ref: "packages/sim/src/ancients.ts the nadja fortune `power` override (cost 2, usesPerTurn 2); packages/sim/src/reducer.ts the heroPower usesPerTurn gate" },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-03',
    title: "Nadja × Ancient of War: Start of Combat, the left-most minion gains Rally: give your minions +3 Attack per Gold spent this turn",
    statement:
      "With the Ancient of War, at Start of Combat the left-most living minion gains Rally and \"give your minions +3 Attack for each Gold you spent this turn\", where this turn is the Shop turn that just ended (the Gold-spent tally a combat Shout reads). The amount is fixed for the fight. Each Rally fire gives every friendly minion, the Rallying one included, the Attack as a combat buff; Rally doublers repeat it; a Gilded body gives the same. The grant lives on the combat body only and is gone after the fight. Nothing spent: no Rally. The power prints the Gold spent and the Attack it gives, live.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'War: Start of Combat: Your left-most minion gains Rally: give your minions +3 attack per gold spent this turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts socRallyPerGoldSpent / ancientNadjaRallyAttack; packages/core/src/combat/simulate.ts ancientSocRally; packages/core/src/effects/arena.ts rallyBuff self / fixed' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-21 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). The "itself included", "combat only" and "the Shop turn just ended" readings await owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-04',
    title: 'Nadja × Ancient of Genesis: Goldspring also gets a random minion of your Shop tier or lower',
    statement:
      "With the Ancient of Genesis, every Goldspring use gives its +1 max Gold and also puts a random minion in hand: the run's pool, your Shop tier or lower, your types (the random-minion Shout pick), seeded off the run. Hand full: no minion. Wishbone / Empowerment repeat it along with the Gold.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'Genesis: Goldspring also grants a random minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts goldspringGrantsMinion / ancientAfterGoldspring; packages/sim/src/reducer.ts gainMaxMana branch' },
    ],
    currentBehaviour: 'SUPERSEDED 2026-11-16 by R-ANCPASS2-22 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). The "Shop tier or lower, to hand" reading awaits owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-05',
    title: 'Nadja × Ancient of Time: Goldspring turns passive; End of Turn, +1 max Gold',
    statement:
      "With the Ancient of Time, Goldspring becomes passive and at every End of Turn (its own beat, the virtual recurring End-of-Turn entry Robin's Time uses) Nadja gains +1 max Gold, permanently, with no cap. The power prints the total so far.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'Time: Goldspring becomes: End of Turn: Gain +1 max gold.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts eotMaxGold (reused) / ancientRunRobinMaxGold; packages/sim/src/recruit.ts recurringEotEffects' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCNADJA-06',
    title: 'Nadja × Ancient of Bonds: every Gold spend gives 2 random friendly minions +2/+4',
    statement:
      'With the Ancient of Bonds, every spend of 1 or more Gold (a buy, a Refresh, an upgrade, a hero power, any spend through the one Gold-spend chokepoint) gives 2 different random board minions +2/+4, permanently, seeded off the run. It pays once per spend, never once per Gold. A free action spends nothing and pays nothing. Empty board: nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Nadja Ancients)', quote: 'Bonds: Give 2 random minions +2/+4 whenever you spend gold.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts spendGoldBuffsRandom / ancientOnSpendGold; packages/sim/src/reducer.ts spendGold' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag). The "per spend, not per Gold" and "board minions only" readings await owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsNadja.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCBRACKUS-02',
    title: 'Brackus × Ancient of Fortune: every 50 Gold spent opens a Tier 7 Discover',
    statement:
      "With the Ancient of Fortune, every Gold Brackus spends (the one spend chokepoint that also drives Summit's own lock) adds to a running count from the pick. Every 50 opens a Discover of a Tier 7 minion (a fixed-tier Discover, so it needs no Tier 7 access). It repeats; one big spend that crosses 50 more than once queues one Discover per 50. The power prints the Gold still to spend.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Brackus Ancients)', quote: 'Fortune: When you spend 50g, Discover a Tier 7 minion.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts goldSpentDiscoverTier7 / ancientOnGoldSpent; packages/sim/src/reducer.ts spendGold' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBrackus.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-ANCBRACKUS-04',
    title: 'Brackus × Ancient of Genesis: Summit needs 40 more Gold and the Tier 7 becomes Gilded when it unlocks (already unlocked: after 30 more Gold)',
    statement:
      "With the Ancient of Genesis, a Summit pick still locked when the Ancient is picked has 40 Gold added to its lock, and becomes Gilded the moment it unlocks. When Summit has already unlocked, the Tier 7 becomes Gilded after 30 more Gold spent. It happens once. The Gilded minion is the Summit pick when it is still yours and not Gilded, else another non-Gilded Tier 7 you hold (board first, then hand); holding no Tier 7 at all, you get a Gilded copy of the Summit pick instead. The power prints the lock as it stands and the Gold left until the Gild.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Brackus Ancients)', quote: 'Genesis: Add 40 gold to Summit. When it triggers, it grants or makes your Tier 7 Gilded. (if it has triggered already, after 30 more gold, the Tier 7 becomes Gilded.)' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts summitGildTier7 / brackusOnPick / brackusGild / ancientOnGoldSpent' },
    ],
    currentBehaviour: 'Conforms (built 2026-10-06). Dev-only (Scene Builder, Set 3, the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsBrackus.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-RUNESLOT-01',
    title: "A runeforge hero's own forge pick sits in the hero-power slot, and only there",
    statement:
      "The rune a hero's OWN Runeforge sells (Runesmith's turn-5 forge, Guardian's turn-8 Epic forge) is shown in the "
      + "hero-power slot for the rest of the run, and that slot is never re-stamped by a later forge: the universal "
      + "turn-6 Basic and turn-9 Epic forges, quest/rune-opened forges, and any Epic forge before turn 8 ("
      + "Ornate Clock) leave it alone. The rune rack beside the hero shows every OTHER owned rune and leaves out one "
      + "copy of the power-slot rune, so no rune is drawn twice and no badge ever sits outside the rack's three "
      + "sockets. A second copy of that rune (Duplication's copy, or the same rune bought again) is a rune of "
      + "its own and keeps a rack socket. Rune FX that start from or land on a rune (procs, End-of-Turn tendrils, "
      + "cast flourishes, the lock-in arrival) use the power slot when that is where the rune sits.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-06 (runeforge heroes UI)', quote: "the hero power runeforge selection should sit in the hero power slot. this is currently broken - there is a floating copy of the rune that was selected on turn 9's runeforge." },
      { kind: 'owner-chat', ref: 'Owner report 2026-10-06 (runeforge heroes UI)', quote: "we need to change the text to say copy the first epic rune you select and remove the extra ui element floating without a rune slot." },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts buyRune (guardianForge / GUARDIAN_FORGE_WAVE); packages/ui/src/heroSlotRune.ts rackRunes / runeNodeEl; packages/ui/src/QuestBadges.tsx; packages/ui/src/StatusBar.tsx data-hero-rune' },
    ],
    contentIds: ['rune_duplication'],
    currentBehaviour:
      "Conforms since 2026-10-06. Before: every Epic forge stamped Guardian's power slot, so the turn-9 pick replaced "
      + "the turn-8 rune there, and the rack drew all owned runes, so Guardian or Runesmith with Duplication "
      + "showed a 4th badge floating beside the 3rd socket. PARTIAL: a Guardian who leaves his turn-8 forge without "
      + "buying has the turn-9 pick land in the power slot; the opponent duel frame still draws every rune of a "
      + "snapshot (it carries no power-slot grant); and a Runesmith holding Duplication AND Epic Forge can "
      + "still own more rack runes than the three sockets.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeforgePowerSlot.test.ts', 'packages/ui/src/heroSlotRune.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: "R-ANCRAYSE-01",
    title: "Rayse × Ancient of Death: Avenge (4) on one running count across Shop and combat summons a growing Sprout",
    statement:
      "With the Ancient of Death, Rayse has a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire summons a Sprout (a NEW 1/1 neutral token, `raysesprout`, not the Sprout spell) at the current size, then every later Sprout is +1/+1 bigger (1/1, 2/2, 3/3, ...). A combat Sprout is a real combat summon, so Empowering Vines gives it +2/+3 and Taunt; a Shop Sprout lands on the board as a Shop summon (a full board overflows, the size still grows). Fury fires the combat half again. The power prints the next Sprout's size and the deaths left, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Death: \"Avenge (4): Summon a 1/1 Sprout and improve this.\"" },
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "every hero Avenge: ONE running count of friendly minion deaths across Shop AND combat" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeSummonSprout / ancientHeroAvengeShopDeath / batch5AfterCombat; packages/core/src/combat/simulate.ts ancientSproutAvenge; packages/content/src/cards/set1/tokens.ts raysesprout" },
    ],
    contentIds: ["raysesprout"],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCRAYSE-02",
    title: "Rayse × Ancient of Fortune: summons gain +1 Attack per Gold spent this turn, in the Shop and in combat",
    statement:
      "With the Ancient of Fortune, every friendly minion summoned gains +1 Attack for each Gold spent this turn. Cross-phase by default: a Shop summon (a play, a token) gains it permanently at the summon chokepoint; a combat summon gains it as a combat buff, using the Gold spent in the Shop turn that just ended (frozen for the fight).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Fortune: \"Your summons gain +1 attack for every gold spent this turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts summonGainPerGoldSpent / ancientOnShopSummon / batch5CombatMods (ancientSummonGain)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCRAYSE-03",
    title: "Rayse × Ancient of War: the first 3 minions summoned each combat attack immediately",
    statement:
      "With the Ancient of War, the first 3 friendly minions to enter play in each combat (a Rise / Rebirth return counts, being a summon) attack immediately through the shared attacks-immediately queue (R-ORD-05).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "War: \"Your first 3 summoned minions attack immediately.\" (per combat, the attacks-immediately interrupt)" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts applyCombatSummonGrants (ancientSummonsAttack)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCRAYSE-04",
    title: "Rayse × Ancient of Genesis: the first 2 minions summoned each combat summon twice",
    statement:
      "With the Ancient of Genesis, the first 2 friendly summons in each combat each summon one extra copy (Lord of the Risen's Genesis with a budget, `ancientSummonExtraLimit`). A Rise / Rebirth return counts toward the 2, following the Risen precedent. The extra copies never spend the budget themselves.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Genesis: \"The first 2 minions you summon in combat summon twice.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts summonsSummonExtra (limit); packages/core/src/combat/simulate.ts summonExtraFor" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-10 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCRAYSE-05",
    title: "Rayse × Ancient of Time: End of Turn, a random friendly minion without Rise gains Rise permanently",
    statement:
      "With the Ancient of Time, a recurring End-of-Turn entry (its own beat) gives a random friendly minion that does not already have Rise the Rise keyword, permanently. If every minion already has Rise, nothing happens.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Time: \"End of turn give a minion Rise.\" OWNER: a random friendly minion without Rise gains Rise permanently." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotGrantRise / ancientRunRayseEotRise; packages/sim/src/recruit.ts recurringEotEffects (ancientRayseEotRise)" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-09 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCRAYSE-06",
    title: "Rayse × Ancient of Bonds: each combat summon gives 2 other random friendly minions +3/+3",
    statement:
      "With the Ancient of Bonds, every friendly minion summoned in combat (a return included) gives 2 distinct random OTHER living friendly minions +3/+3 as a combat buff. The summoned minion never picks itself.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Bonds: \"When a minion is summoned in combat, give 2 friendly minions +3/+3.\"" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts summonEntryEffects (ancientSummonBuffOthers)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRayse.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-CASSEN-02",
    title: "Cassen: Shed / House / Bridge / Castle (Zeppelin from Tier 6), 3 offered, never the same twice in a row, +1 max Gold per payout",
    statement:
      "Cassen's Commission has four jobs: Shed (Discover a Shop spell, 1 turn), House (gain 4 Gold, 2 turns), Bridge (Discover a minion from your Shop Tier, 3 turns) and Castle (reduce the cost of upgrading your Shop by 3, 3 turns). From Shop Tier 6 the Castle is replaced by the Zeppelin (Discover a Tier 7 minion, 2 turns). Every turn 3 are offered, and the job started last is never offered next (a Castle then a Zeppelin counts as a repeat), so with a previous pick the offer is exactly the other three; before the first pick 3 of the 4 are drawn, seeded by the run and the turn. With the Ancient of Time's second slot, \"last\" is the one started most recently. A Castle already working when you reach Tier 6 stays a Castle. Every finished commission also gives +1 max Gold, permanently, spendable that turn; it is part of the payout, so the Ancient of Bonds doubles it. The power and the picker print each job's live reward and turns left. A save working an old Citadel or Fortress pays the new Castle or Zeppelin.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-16 (Cassen rework)", quote: "cassen cannot repeat the same commission in a row, so it cant pick the discover a minion twice in a row etc" },
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-16 (Cassen rework)", quote: "every commission finished also grants cassen +1 max gold." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts commissionOffer / commissionRewardOf / COMMISSION_DELAY; packages/sim/src/reducer.ts payCommissionOnce" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-CASSEN-01. Live in every mode. PARTLY SUPERSEDED 2026-11-25 by R-CASSEN-03: no commission gives max Gold any more.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCCASSEN-01",
    title: "Cassen × Ancient of Death: Avenge (7) on one running count advances the running commission a turn",
    statement:
      "With the Ancient of Death, Cassen has a hero Avenge (7) on ONE running count of friendly deaths across the Shop and combat. Each fire makes the running commission land one turn sooner; with none running it does nothing. A Shop fire that brings it due pays it at once (the next action boundary); a combat fire is counted at settle, so it lands at the next Shop's opening payout. The power prints the deaths left and the commission's due turn, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Death: \"Avenge (7): advance your commission 1 turn.\" With no commission running it does nothing." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeAdvanceCommission / ancientCommissionDueNow; packages/core/src/combat/simulate.ts ancientAvengePulse; packages/sim/src/reducer.ts action boundary" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase) and 2026-11-19 by R-ANCIENT-CARRYOVER-02 (Avenge (5), was 7). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCCASSEN-02",
    title: "Cassen × Ancient of Fortune: a commission payout also banks 5 free Refreshes",
    statement:
      "With the Ancient of Fortune, each commission payout also adds 5 free Refreshes to the bank.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Fortune: \"Commission also grants 5 free refreshes.\" This applies on payout." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts commissionFreeRefreshes / ancientAfterCommission" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCCASSEN-03",
    title: "Cassen × Ancient of War: a commission payout gives your board minions +8/+8 permanently",
    statement:
      "With the Ancient of War, each commission payout gives every board minion +8/+8, permanently, on the payout's beat.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "War: \"Your minions gain +8/+8 when a commission triggers.\" Board minions, permanent." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts commissionBuffsBoard / ancientAfterCommission" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCCASSEN-04",
    title: "Cassen × Ancient of Genesis: a commission payout also gives a random minion of your Shop tier",
    statement:
      "With the Ancient of Genesis, each commission payout also gives a random minion of exactly your current Shop tier, to hand (a full hand gets none).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Genesis: \"Commission also grants a minion of your tier.\" A random minion of your current Shop tier, to hand." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts commissionGrantsTierMinion / ancientAfterCommission" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCCASSEN-06",
    title: "Cassen × Ancient of Bonds: a commission pays out twice",
    statement:
      "With the Ancient of Bonds, a commission's payout resolves twice: two Discovers, 8 Gold from a House, or 6 off a Castle, and 2 max Gold. The Commission text prints the doubled numbers.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Bonds: \"Commission pays out twice.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts commissionPaysTwice / ancientCommissionReps; packages/sim/src/reducer.ts payCommission" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCDRAKKO-02",
    title: "Drakko × Ancient of Fortune: Shout minions cost 1 Gold less",
    statement:
      "With the Ancient of Fortune, every Shop minion with a Shout costs 1 Gold less, floored at 0 together with every other discount.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Fortune: \"Shout minions cost 1 Gold less.\" Floor at 0." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientShoutDiscount; packages/sim/src/reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCDRAKKO-03",
    title: "Drakko × Ancient of War: Start of Combat, +1/+1 to a random minion, repeated per Shout triggered this turn",
    statement:
      "With the Ancient of War, Start of Combat gives a random friendly minion +1/+1, then repeats once per Shout FIRE in the Shop turn that just ended (a Drakko repeat is its own fire). Each step is its own beat and re-draws its random minion (the repeat-vs-lump rule). A combat buff.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "War: \"Start of Combat: Give a minion +1/+1. Repeat for every Shout triggered this turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socBuffPerShout; packages/core/src/combat/simulate.ts ancientSocRandomBuffs" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCDRAKKO-04",
    title: "Drakko × Ancient of Genesis: Drumline completes up to 3 times, needing 6, then 5, then 4 Shout buys",
    statement:
      "With the Ancient of Genesis, Drumline resets after each completion until it has completed 3 times, and each completion needs one Shout buy fewer: 6, then 5, then 4. A Drumline completed before the pick counts as the first completion and reopens at 5.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Genesis: \"Drumline can be completed 3 times and costs 1 Shout less per reset.\" 5, then 4, then 3 Shout buys." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "make drakko require 6 shout minions" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts drumlineRepeats / ancientDrumlineNeed / ancientDrumlineComplete; packages/sim/src/reducer.ts drakkoQuestBuy" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-01",
    title: "Flash × Ancient of Death: with First or Last armed, the 2nd enemy minion you kill is copied too",
    statement:
      "With the Ancient of Death, while First or Last is armed, the 2nd enemy minion killed in that combat is also copied to hand, the moment it dies. Unarmed, nothing (it is an addition to the claim).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Death: \"Also get a copy of the 2nd minion that dies.\" OWNER: the 2nd ENEMY minion you kill in combat." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts noteKill (ancientFlash.second)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-02",
    title: "Flash × Ancient of Fortune: First or Last costs 0 Gold",
    statement:
      "With the Ancient of Fortune, arming First or Last costs nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Fortune: \"First or Last costs 0 Gold.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts flash.fortune power override" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-01 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-03",
    title: "Flash × Ancient of War: Pummel (400), once per combat, copies a random enemy minion",
    statement:
      "With the Ancient of War, a hero-level Pummel (400) on the shared lifetime damage tally pays once per combat: a copy of a random living enemy minion, to hand, the moment the threshold is crossed.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "War: \"Pummel (400): get a copy of a random enemy minion (once per combat).\" Use the hero Pummel tally." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts noteAncientPummel (ancientFlash.pummel)" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-02 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-04",
    title: "Flash × Ancient of Genesis: First or Last's claim grants 2 copies (times Wishbone's)",
    statement:
      "With the Ancient of Genesis, First or Last's claim grants 2 copies. Wishbone multiplies it (2 copies per Wishbone repeat).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Genesis: \"First or Last grants 2 copies.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientFlashCopies; packages/sim/src/reducer.ts flashCopies" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-05",
    title: "Flash × Ancient of Time: Start of Combat, a copy of a random enemy minion",
    statement:
      "With the Ancient of Time, Start of Combat gives a copy of a random living enemy minion, to hand, with no arming needed.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Time: OWNER completed the line: \"Start of Combat: get a copy of a random enemy minion.\"" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts Start of Combat (ancientFlash.soc)" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-03 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCFLASH-06",
    title: "Flash × Ancient of Bonds: Flash's copies are exact (stats, keywords, Gilded)",
    statement:
      "With the Ancient of Bonds, every copy Flash gets is an exact copy of the body: its Attack, its maximum Health, its keywords and its Gilded state, as it stood when it died (or was copied), set as the card lands in hand.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Bonds: \"The minion you get is an exact copy.\" Copies to hand keep stats, keywords and Gilded." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts flashToHand (ShoutCarry.handExact); packages/sim/src/reducer.ts hand-grant settle" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-01",
    title: "Gildmaster × Ancient of Death: Avenge (14) on one running count gets a Goldcrafter",
    statement:
      "With the Ancient of Death, Gildmaster has a hero Avenge (14) on ONE running count of friendly deaths across the Shop and combat. Each fire gets a Goldcrafter (the spell token), to hand: in the Shop right then, in combat mid-fight. Fury fires the combat half again.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Death: \"Avenge (14): Get a Goldcrafter.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeGrantCard / ancientHeroAvengeShopDeath; packages/core/src/combat/simulate.ts ancientGorrAvenge" },
    ],
    contentIds: ["goldcrafter"],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-08 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-02",
    title: "Gildmaster × Ancient of Fortune: every Triple Reward also gains 5 Gold",
    statement:
      "With the Ancient of Fortune, every Triple Reward you get also gains 5 Gold right then (Braum's Fortune primitive).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Fortune: \"Triple Rewards also grant 5 Gold.\" Reuse tripleRewardGold {gold:5}." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tripleRewardGold / ancientOnTripleReward" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-03",
    title: "Gildmaster × Ancient of War: Pummel (1000), once per combat, adds a use to Gildcrafter",
    statement:
      "With the Ancient of War, a hero-level Pummel (1000) on the shared lifetime damage tally pays once per combat: Gildcrafter's whole-game use budget grows by 1 (3, then 4, ...), banked at settle. It is still once per turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "War: \"Pummel (1000): Gain a charge of Gildmaster.\" This is +1 to the use budget." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pummelPowerUse / batch5AfterCombat (powerOverride.maxUses)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-04",
    title: "Gildmaster × Ancient of Genesis: every Triple Reward triggers twice",
    statement:
      "With the Ancient of Genesis, EVERY Triple Reward (a Gilded play, a Keshi crown, a Corrupted Tome extra) is granted twice. The repeat never repeats itself.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Genesis: \"Triple Rewards trigger twice.\" OWNER: EVERY Triple Reward, hooked in grantGoldenDiscover." },
      { kind: 'code', ref: "packages/sim/src/reducer.ts grantGoldenDiscover (tripleRewardRepeating)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-05",
    title: "Gildmaster × Ancient of Time: Gildcrafter turns passive; Start of Turn gilds a random friendly minion",
    statement:
      "With the Ancient of Time, Gildcrafter becomes passive, and every Start of Turn (its own beat) makes a random non-Gilded friendly board minion Gilded. No such minion: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Time: \"Gildcrafter becomes: Start of Turn: Make a random friendly minion Gilded.\" The power becomes passive and gilds a random non-Gilded friendly minion at Start of Turn." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotGildRandom / gildmasterStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-ANCGILD-06",
    title: "Gildmaster × Ancient of Bonds: playing a Gilded minion gives your Gilded minions +5/+5, repeated per Gilded minion this game",
    statement:
      "With the Ancient of Bonds, playing a Gilded minion gives every Gilded board minion (the played one included) +5/+5, then repeats once for every minion made Gilded this game (the run's gild count, from the start of the run, before the pick included). Each step is its own tick (the repeat-vs-lump rule), from the hero power.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-09 (Ancients batch: Rayse, Cassen, Drakko, Flash, Gildmaster)", quote: "Bonds: \"Playing a triple grants your Gilded minions +5/+5. Repeat for every Gilded minion this game.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts gildedPlayBuffsGilded / gildmasterOnPlay" },
    ],
    currentBehaviour: "Conforms (built 2026-10-09). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: "R-DISCO-01",
    title: "Disco Dan has 0 Gold on turn 1",
    statement:
      "Disco Dan can spend no Gold on turn 1 (no buy, roll, level up or hero power; Freeze is free and stays open, R-DISCO-02), so he has 0 Gold on that turn. Only that turn's Gold is removed: from turn 2 on he is paid the same Gold as every other hero.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-13 (Disco Dan turn-1 Gold)", quote: "disco dan shows 3 gold available on turn 1, even though he cannot make any turns, can we reduce that to 0 for that round?" },
      { kind: 'code', ref: "packages/sim/src/state.ts createRun (the Setlist block sets embers to 0, maxEmbers untouched)" },
    ],
    currentBehaviour: "Conforms (built 2026-10-13). createRun opens a Disco Dan run on 0 Gold; the turn-2 refill reads maxEmbers, which is unchanged.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/run.test.ts"], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: "R-HERO-REROLL-01",
    title: "Hero select: one re-roll per hero select swaps one offered hero for a new one, in every mode",
    statement:
      "Every hero select allows ONE re-roll. The player picks any one offered hero and swaps it for a new one in its place; "
      + "after that one use every re-roll control disappears. The new hero is drawn from the same pool the offer was drawn "
      + "from (Ranked: the heroes the run's tribes allow, so Foreman Flint never comes without Dwarves) and is never a hero "
      + "already offered, nor the one just re-rolled away. The draw is seeded (the run seed plus \"hero-reroll\"), never "
      + "random at the moment, and the run records it (slot, old hero, new hero) for saves, replays and telemetry. A ranked "
      + "entry keeps the re-roll: closing the game on hero select reopens the re-rolled heroes with the re-roll spent. In "
      + "Versus the SERVER draws the hero from the match seed, once per player per match, before the pick and the 20 s "
      + "deadline (the clock keeps running), and the opponent never sees it; a timeout auto-pick picks from the current three. "
      + "Practice and Gauntlet show their whole pool, so there is nothing to draw and no control. The Tutorial has no hero "
      + "select (its hero is authored).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-15 (hero select re-roll)", quote: "add a feature to the hero select that allows a player to re-roll a single hero option once to get a new one in its place" },
      { kind: 'owner-chat', ref: "Same session, 2026-10-15 (owner choices)", quote: "ONE re-roll total per hero select (pick any one offered hero and swap it for a new one; then the option is gone), in ALL modes: Ranked, Practice, Versus and Gauntlet" },
      { kind: 'code', ref: "packages/sim/src/heroReroll.ts rollHeroReroll / heroRerollCandidates; packages/ui/src/store.ts rerollHero + heroRerollPoolOf + pickHero (run.heroReroll); packages/ui/src/rank/rankedEntry.ts heroReroll; packages/ui/src/HeroSelect.tsx (.hcreroll + the swap); packages/ui/src/versus/versusStore.ts rerollVersusHero; supabase/migrations/2026-10-15-versus-hero-reroll.sql versus_reroll_hero" },
    ],
    currentBehaviour: "Conforms (built 2026-10-15; 2026-10-15-versus-hero-reroll.sql applied the same day). A Versus server that refuses the re-roll hides the control for that match.",
    example: "Ranked offers Indy, Warden, Keshi. Re-roll Warden: Warden dissolves and, say, Rayse coalesces in its place; the three re-roll buttons are gone. Pick Rayse: the run records { slot 1, warden to rayse }.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroReroll.test.ts", "packages/sim/src/versus/versusHeroReroll.db.test.ts", "packages/ui/src/heroReroll.test.tsx"], lastVerifiedAt: '2026-10-15' },
  },
  {
    id: "R-HERO-POWER-FRESH-01",
    title: "A newly found hero power arrives ready: spend state belongs to the power, not the slot",
    statement:
      "Every way a run puts a hero power into a slot mid-run (Mimic's turn-start pick, Void's turn-4 pair, Power Shifter, "
      + "Second Calling) gives the arriving power ITS OWN spend state: its once-per-game latch and its whole-game use count. "
      + "A power the run never spent arrives ready, whatever the power it replaced had used. A power found AGAIN keeps what "
      + "it spent itself (a Mimic re-finding a used Masterwork gets no free Gild; Jenkins keeps his dig count). The per-turn "
      + "charge re-arms on every arrival. A passive quest or forge (Drakko's and Chronos' quests, Runesmith's forge) spends "
      + "the latch of the slot that holds it, never the other slot's power; since R-HERO-POWER-REPLACED-02 it only runs "
      + "while held, so a shifted-away quest no longer progresses at all.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-20 (Copy Machine came spent)", quote: "copy machine came spent - i had used masterwork before this, maybe that's why? it should reset from finding a new hero power tho" },
      { kind: 'code', ref: "packages/sim/src/heroes.ts swapPowerLatch / powerLatchSpent / markPowerLatchSpent; packages/sim/src/reducer.ts pickPower, drakkoQuestBuy, chronosQuestBuy, buyRune / skipRuneforge; packages/sim/src/recruit.ts giftSecondCalling; RunState.powerLatches" },
    ],
    currentBehaviour: "Conforms (built 2026-10-20). Before: the slot latch was reset only on a hero's FIRST adoption, so Copy Machine found a second time inherited Masterwork's spent flag.",
    example: "Mimic wears Copy Machine (unused), then Masterwork and Gilds a minion, then finds Copy Machine again: it is ready and copies a minion.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroPowerArrivesReady.test.ts"], lastVerifiedAt: '2026-10-20' },
  },
  {
    id: "R-HERO-GRANT-RELEASE-01",
    title: "A new hero power replaces the old one fully: the button shows it, and the old power's rune stops",
    statement:
      "When a run gains a NEW power in its main slot (Power Shifter, Mimic's pick, Void's first pick), the hero's own power "
      + "is replaced completely. The rune or quest that power granted (Runesmith's turn-5 forge rune, Guardian's turn-8 Epic "
      + "rune, Fi / Coran's hero quest) leaves the power slot, so the button shows the new power's art, name, rule and cost. "
      + "A granted RUNE also stops working, in the Shop, at End of Turn and in combat: what it switched on is switched off and it "
      + "leaves the rune list. What it already delivered stays (cards, Gold, stats already given, a cost cut already taken). "
      + "Runes bought at a Runeforge are not affected, including another copy of the same rune. A second power added BESIDE the "
      + "main one (Second Calling, Void's second pick) replaces nothing. A granted quest keeps running as an ordinary quest.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-26 (Runesmith screenshot: Shopkeep label, bell art)", quote: "runemaster got a new hero power here but the art didnt change to it. can you fix that" },
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-26 (ruling relayed by the coordinator)", quote: "this would replace whatever rune mechanic he has, so if he had a rune that was passively doing something, that would not be active anymore. (the one he selected from his hero power)" },
      { kind: 'code', ref: "packages/sim/src/heroGrant.ts heroGrantOf / captureHeroGrantRune / releaseHeroGrant; packages/sim/src/reducer.ts buyRune, pickPower; packages/ui/src/StatusBar.tsx, heroSlotRune.ts, QuestBadges.tsx" },
    ],
    currentBehaviour: "Conforms (built 2026-10-26). Before: the slot grant (`heroGrantArt`) was never released, so the button kept the old rune's art and name over the new power's cost, and the rune kept working.",
    example: "Runesmith takes Rune of Shopkeep at his forge, then Power Shifter gives him Goldspring: the button shows Goldspring's art and name, and his upgrade cost no longer drops by 3 each End of Turn.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroGrantRelease.test.ts", "packages/ui/src/heroPowerArtFollowsPower.test.tsx"], lastVerifiedAt: '2026-10-26' },
  },
  // ── ANCIENT PASS 2 (owner 2026-11-16): reworked pairings; each supersedes the old rule named in its statement. ──
  {
    id: "R-ANCPASS2-01",
    title: "Flash × Ancient of Fortune: the minion First or Last gets is Gilded if you lose that combat",
    statement:
      "With the Ancient of Fortune, First or Last keeps its normal price. The copies its CLAIM grants (the first kill, or the last kill at the fight's end) arrive GILDED when the side LOSES that combat (never on a win or a draw): the claim's hand-grant indices are kept through the fight, and once the outcome is known they ride `ShoutCarry.handGilds` (the Braum channel), so settle gilds them as they land and the combat hand entry shows them Gilded. Other Flash copies (Death's 2nd kill, War's Pummel) are not claims. Supersedes R-ANCFLASH-02 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Flash / fortune: The minion you get from First or Last is Gilded if you lose the combat. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts flashGildOnLoss; packages/core/src/combat/simulate.ts flashToHand (claim) + flashClaimIdx + the post-finishFlashLast gild" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-02",
    title: "Flash × Ancient of War: Pummel (400) copies a random enemy minion, twice per combat",
    statement:
      "With the Ancient of War, the hero Pummel (400) on the lifetime landed-damage tally pays a copy of a random living enemy minion at each crossing, at most TWICE per combat (`ancientFlash.pummel.max`); later crossings that fight still count toward the tally. The power prints the payouts left this combat (live through a fight) and the Pummel progress. Supersedes R-ANCFLASH-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Flash / war: twice per combat" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pummelEnemyCopy (perCombat) / pass2PowerText; packages/core/src/combat/simulate.ts noteAncientPummel (ancientPummelPays)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-03",
    title: "Flash × Ancient of Time: the minion First or Last gets also gives its stats to a random friendly minion, permanently",
    statement:
      "With the Ancient of Time, each copy First or Last's claim grants also gives its printed stats (the plain copy's Attack and Health) to one random living friendly body right then, on its own beat: a combat buff the body keeps as `permaGain`, so it is permanent. No claim armed: nothing. The old Start-of-Combat enemy copy is gone. Supersedes R-ANCFLASH-05 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Flash / time: minions granted from first or last grant its stats to a random friendly minion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts flashClaimGivesStats; packages/core/src/combat/simulate.ts flashToHand (claimStats)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlash.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-04",
    title: "Frantic Frank × Ancient of War: Pummel (300) gains a Clearance stack (replaces Avenge (3))",
    statement:
      "With the Ancient of War, a REPEATING hero Pummel (300) on the lifetime landed-damage tally (`ancientPummelCharge` with `repeat`) gains one Clearance stack at every crossing, mid-fight, pulsed on `ANCIENT_CLEARANCE_STACK_FLAG` so the banked count ticks live; settle banks the pulses and the tally. Deaths no longer gain stacks. Stacks are spent exactly as before (a Clearance past the turn's own use takes one) and the red uses badge is unchanged; there is no centre Avenge countdown any more. The power prints the banked stacks and the Pummel progress, both live through a fight. Supersedes R-ANCFRANK-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Frantic Frank / war: Pummel instead of Avenge. pummel (300)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pummelClearanceStack / pass2CombatMods / ancientAfterCombat; packages/core/src/combat/simulate.ts noteAncientPummel (pch.repeat)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFrank.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-05",
    title: "Gambler × Ancient of Fortune: Dice rolls 2 dice, gains both, locks for their average rounded up",
    statement:
      "With the Ancient of Fortune, Dice rolls two dice and gains both, then locks for the AVERAGE of the two, rounded up (a 3 and a 4 lock for 4); the face shown is that lock. Supersedes R-ANCGAMBLER-02 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gambler / fortune: it locks for the average of the 2 die" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts the dice branch (Math.ceil average)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-06",
    title: "Gambler × Ancient of Time: a roll of 1 gets a Tier 6 spell, 2 a Tier 6 minion, 3 a Gift Discover",
    statement:
      "With the Ancient of Time, Dice still gives its Gold on every roll, and a 1 also gets a random Tier 6 Shop spell (the run's spell pool), a 2 a random Tier 6 minion (the run's buyable pool, your types), a 3 a Discover of a Gift (`GIFT_IDS`). A 4, 5 or 6 gives only the Gold. Hand full: no card. The old locked first-minion discount is gone. Supersedes R-ANCGAMBLER-05 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gambler / time: Roll 1: random Tier 6 spell. Roll 2: random Tier 6 minion. Roll 3: Discover a Gift. 4-6 just give gold" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceRollGrants / gamblerTimeGrant (ancientAfterDice)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-07",
    title: "Gambler × Ancient of Bonds: a Dice roll Discovers 2 minions of the rolled Tier",
    statement:
      "With the Ancient of Bonds, each Dice roll opens TWO Discovers of a minion of exactly the rolled Tier, one after the other (the second queued behind the first). Supersedes R-ANCGAMBLER-06 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gambler / bonds: When you roll, Discover 2 minions of that Tier. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceDiscoverTier (count) / ancientAfterDice" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-08",
    title: "Gildmaster × Ancient of Death: Avenge (17) gets a Goldcrafter",
    statement:
      "With the Ancient of Death, the hero Avenge on one running count across Shop and combat now fires every 17th friendly death (was 14), getting a Goldcrafter. Supersedes R-ANCGILD-01 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gildmaster / death: avenge 17" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.gildmaster.death (avengeGrantCard every 17)" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-19 by R-ANCIENT-CARRYOVER-01 (now \"When 17 friendly minions die\", a carry-over count); before that partly superseded 2026-11-18 by R-AVENGE-PER-COMBAT-01. Was: Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGildmaster.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-09",
    title: "Gorr × Ancient of War: Pummel (200) copies a random friendly minion, once per turn",
    statement:
      "With the Ancient of War, the repeating hero Pummel (200) pays at most ONE plain copy of a random living friendly minion per turn. Pummel only counts combat damage and there is one fight a turn, so the cap is one payout a fight (`ancientPummelCopy.max = 1`); the tally keeps counting past it. Supersedes R-ANCGORR-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gorr / war: add a cap. once per turn" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pummelCopyWarband (perCombat); packages/core/src/combat/simulate.ts noteAncientPummel (pc.max)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorr.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-10",
    title: "Gorr × Ancient of Time: End of Turn, refresh the Shop with your most common type and freeze it",
    statement:
      "With the Ancient of Time, at End of Turn (the `ancientGorrEotCopy` virtual recurring entry, its own beat) the Shop is rerolled through the Grand Larceny refresh tail (the roll, the Enchanted roll, the refresh watchers) narrowed to your most common board type (Frank Genesis' `rollTribe` channel; no type: an ordinary refresh), then frozen, so the next turn opens on it. The Starform keeps its slot. The old End-of-Turn copy is gone. Supersedes R-ANCGORR-05 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gorr / time: Change: End of Turn, refresh the Shop with your most common type and freeze it" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotRefreshTopTribeFreeze / ancientRunGorrEotCopy" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorr.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-11",
    title: "Gorun × Ancient of Death: a dying friendly minion gives its Attack to a random friendly minion, twice per turn across Shop and combat",
    statement:
      "With the Ancient of Death, the Attack gift fires at most TWICE per turn. A Shop destroy (any Shop or End-of-Turn death path) spends one of the turn's two and gives permanently; the fight gets what the Shop left (`ancientDeathGivesAttack.left`), each combat gift a combat buff. A new turn resets it. The power prints the gifts left this turn (the Shop count; it does not tick mid-fight). Supersedes R-ANCGORUN-01 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Gorun / death: twice per turn. (this should work in shop if a minion is destroyed in recruit phase, and counts towards the 2 turn max.)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts deathGivesAttack (perTurn) / gorunShopDeath / gorunGivesThisTurn; packages/core/src/combat/simulate.ts deathGivesUsed" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-12",
    title: "Hunch × Ancient of Bonds: your first 3 targeted spells each turn cast twice",
    statement:
      "With the Ancient of Bonds, the first 3 TARGETED spells cast from hand each turn cast twice (a x2 multiplier folded into `spellCasts`, read-only so the hand badge previews it; each from-hand cast site spends one through `ancientNoteHandSpellCast`). Untargeted spells neither double nor spend it. A new turn resets it. The power prints the doubles left this turn. The old edge buff is gone. Supersedes R-ANCHUNCH-06 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Hunch / bonds: Your first 3 targeted spells each turn cast twice. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts firstTargetedSpellsTwice / ancientTargetedSpellMult / ancientNoteHandSpellCast; packages/sim/src/recruit.ts spellCastsWithout; packages/sim/src/reducer.ts the play + chooseOne cast sites" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsHunch.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-13",
    title: "Indy × Ancient of Genesis: Masterwork's 2 copies are plain",
    statement:
      "With the Ancient of Genesis, Masterwork gets 2 PLAIN copies of the chosen minion (the printed card: no buffs, never Gilded) instead of Gilding it, and the offer text says plain.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Indy / genesis: Are Masterwork's 2 copies exact or plain? Plain copies" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientReplacesPowerGild (grantMinionToHandOrBoard, plain)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancients.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-14",
    title: "Juggler × Ancient of Fortune: Carnival Coins give 2 Gold",
    statement:
      "With the Ancient of Fortune, a Carnival Coin gives 2 Gold (was 3), and its text says so on every surface. Supersedes R-ANCJUGGLER-02 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Juggler / fortune: 2 Gold instead of 3" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.juggler.fortune (coinGold 2)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-15",
    title: "Juggler × Ancient of Time: End of Turn, Carnival Coins improve +1/+1 per Coin in hand",
    statement:
      "With the Ancient of Time, at End of Turn (the `ancientPass2Eot` virtual recurring entry) the Carnival Coins improve by +1/+1 for each Carnival Coin in hand, through War's `jugglerCoinBonus` channel (Rune of Mastery repeats it), so every later Coin's buff is bigger and the Coin text shows it. No Coin in hand: nothing. The old first-buys Coin is gone. Supersedes R-ANCJUGGLER-05 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Juggler / time: End of Turn: your Carnival Coins improve +1/+1 for each coin in your hand. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotCoinsImprove / ancientRunPass2Eot / ancientCoinBonus; packages/sim/src/recruit.ts recurringEotEffects" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-16",
    title: "Keshi × Ancient of Fortune: opening a Triple Reward gives 3 extra Gold",
    statement:
      "With the Ancient of Fortune, playing a Triple Reward card (whatever gave it, a Crown reward included) opens its Discover and gains 3 Gold right then; getting one pays nothing. The power prints the Gold so far. The old Tier discount is gone. Supersedes R-ANCKESHI-02 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Keshi the Protector / fortune: Change: opening a Triple Reward gives 3 extra Gold" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tripleRewardOpenGold / ancientOnTripleRewardOpen; packages/sim/src/reducer.ts the Triple Reward token branch" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-17",
    title: "Lord of the Risen × Ancient of Genesis: at most 3 extra copies each combat",
    statement:
      "With the Ancient of Genesis, a summon in combat still summons an extra copy, but only the first 3 extras each combat (Rayse Genesis' `ancientSummonExtraLimit` budget); later summons make none. Everything else in R-ANCRISEN-04 holds. Supersedes R-ANCRISEN-04 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Lord of the Risen / genesis: max of 3 per combat" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts summonsSummonExtra (limit 3); packages/core/src/combat/simulate.ts summonExtraFor" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRisen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-18",
    title: "Membrance × Ancient of Bonds: playing a Gilded minion gives 2 Triple Rewards",
    statement:
      "With the Ancient of Bonds, playing a Gilded minion (from hand, an aimed play, a welded Magnetic) gives 2 Triple Rewards in all: the usual one plus one more (`grantGildedPlayRewards`). The old buy-a-copy +5/+5 is gone. Supersedes R-ANCMEMB-06 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Membrance / bonds: Playing a Gilded minion gives you 2 Triple Rewards. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts gildedPlayExtraRewards / ancientGildedPlayExtraRewards; packages/sim/src/reducer.ts grantGildedPlayRewards" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-19",
    title: "Midas × Ancient of War: Start of Combat, 2 random friendly minions gain Ward per Gilded enemy minion",
    statement:
      "With the Ancient of War, at Start of Combat, for each living Gilded enemy body, 2 distinct random living friendly bodies without Ward gain Ward for that combat (`ancientMidasWard`, the side's grant stream). More Ward than bodies: everyone once. No Gilded foe: nothing. The old Start-of-Turn Ward is gone. Supersedes R-ANCMIDAS-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Midas / war: Change: Start of Combat, give 2 random minions Ward for each Gilded enemy minion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socWardPerGildedFoe / pass2CombatMods; packages/core/src/combat/simulate.ts the Start-of-Combat ancientMidasWard block" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-18 by R-ANCWAR-MIDAS-01 (the Ward now counts Midas's own Gilded board minions, one each). Was: Conforms (built 2026-11-16).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-20",
    title: "Mimic × Ancient of War: End of Turn, a friendly minion of each type gains +1/+1 per 2 Shop spells cast this game",
    statement:
      "With the Ancient of War, at End of Turn (the `ancientPass2Eot` virtual recurring entry) one friendly minion of each type (United Front's banner pick) gains +1/+1 for every 2 Shop spells (R-SHOPSPELL-01) cast this game, a Shop buff, so permanent. The count runs from the start of any Ancients run (`AncientsState.shopSpellsCast`), so casts before the pick count. Shop-phase casts only. The old Start-of-Combat United Front is gone. Supersedes R-ANCMIMIC-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Mimic / war: Change: +1/+1 for every 2 Shop spells, at End of Turn" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotUnitedFrontPerShopSpells / ancientNoteShopSpell / ancientRunPass2Eot; packages/sim/src/recruit.ts castSpell's Shop-spell tally" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-21",
    title: "Nadja × Ancient of War: the Start-of-Combat Rally gives +2 Attack per Gold spent this turn",
    statement:
      "With the Ancient of War, the Rally the left-most minion gains gives your minions +2 Attack (was +3) for each Gold spent this turn; the text prints the live total. Supersedes R-ANCNADJA-03 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Nadja / war: Mike: +2 Attack per Gold instead of +3" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.nadja.war (socRallyPerGoldSpent 2)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsNadja.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS2-22",
    title: "Nadja × Ancient of Genesis: Goldspring also gets a random Shop spell from any Tier",
    statement:
      "With the Ancient of Genesis, each Goldspring fire also gets a random Shop spell from the run's spell pool at ANY Tier (`runSpells`, through `conjureToHand`). Hand full: none. The old random minion is gone. Supersedes R-ANCNADJA-04 for this pairing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-16 (Ancient pass 2 review board)", quote: "Nadja / genesis: Goldspring also gives a random Shop spell from any Tier. (Use this)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts goldspringGrantsSpell / ancientAfterGoldspring" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsNadja.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCMIDAS-01",
    title: "Midas × Ancient of Death: Gilded minions carry \"Echo: get a Gold Pouch\"",
    statement:
      "With the Ancient of Death, every Gilded minion (board and hand, whatever gilded it) carries a grafted Echo that gets ONE Gold Pouch (a hero-granted Echo: a Gilded body does not double it). Shop and combat; a Gilded body summoned in combat carries it too. The graft is found by its own marker, never by factory id, so a copied Echo of the same factory is untouched.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Death: \"Gilded minions gain Echo: Get a Gold Pouch\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts gildedEchoGetCard / gildedEchoGraftEffect; recruit.ts applyRuneGrafts; core simulate.ts ancientGildedEcho" },
    ],
    contentIds: ["emberpouch"],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCMIDAS-02",
    title: "Midas × Ancient of Fortune: Gold Pouches give 3 Gold",
    statement:
      "With the Ancient of Fortune, every Gold Pouch gives 3 Gold (the run's `goldPouchValue`, never lowered: Rune of Pillaging's 2 keeps the 3).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Fortune: \"Gold Pouches grant 3g\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts goldPouchValue / batch6OnPick; reducer.ts goldPouchValue rune reward" },
    ],
    contentIds: ["emberpouch"],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCMIDAS-03",
    title: "Midas × Ancient of War: Start of Turn gives a random Gilded minion Ward",
    statement:
      "With the Ancient of War, each Start of Turn a random Gilded board minion WITHOUT Ward gains Ward, permanently, on its own Start of Turn beat. No Gilded minion without Ward: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "War: \"Start of Turn: Give a random Gilded minion Ward\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotWardRandomGilded / batch6StartOfTurn" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-19 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCMIDAS-04",
    title: "Midas × Ancient of Genesis: a Gild grants a Triple Reward as well as the Gold Pouch",
    statement:
      "With the Ancient of Genesis, Midas' Gild reward (`grantGoldenDiscover`, the one chokepoint every Gild reward walks) grants the Gold Pouch AND a Triple Reward.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Genesis: \"Gilding a minion grants a Triple Reward.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts gildAlsoTripleReward / ancientMidasTripleToo; reducer.ts grantGoldenDiscover" },
    ],
    contentIds: ["emberpouch", "discoverspell"],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCMIDAS-05",
    title: "Midas × Ancient of Time: Start of Turn makes a random friendly minion Gilded",
    statement:
      "With the Ancient of Time, each Start of Turn a random non-Gilded board minion becomes Gilded (Gildmaster's Time primitive), on its own beat. The gild grants no reward.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Time: \"Start of Turn: Make a random friendly minion Gilded\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotGildRandom / gildmasterStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCMIDAS-06",
    title: "Midas × Ancient of Bonds: a Gilded minion's stat gain gives your other Gilded minions +2/+2, never re-triggering",
    statement:
      "With the Ancient of Bonds, whenever a board minion that is ALREADY Gilded gains stats, every OTHER Gilded board minion gains +2/+2. Its own grant never triggers it again (no loop). Shop: the reducer's per-action stat diff (+ the End-of-Turn pass); combat: `ctx.buff`, guarded, a combat buff.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Bonds: \"When a Gilded minion gains stats, your other Gilded minions gain +2/+2.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts gildedGainBuffsGilded / midasBondsReact; core simulate.ts ancientGildedBonds" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMidas.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-01",
    title: "Keshi × Ancient of Death: Avenge (4) advances Keshi's Crown by 4",
    statement:
      "With the Ancient of Death, Keshi has a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire advances Keshi's Crown by 4: in the Shop right then, from combat at settle (a pulse per fire, Rune of Fury repeats). A Crown it fills pays at the reducer's action boundary.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Death: \"Avenge (4): Advance Keshi's Crown by 4\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeAdvanceCrown / ancientHeroAvengeShopDeath / ancientCrownDueNow; reducer.ts keshiCrownPayout" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-02",
    title: "Keshi × Ancient of Fortune: minions of your Shop tier cost 1 less",
    statement:
      "With the Ancient of Fortune, a Shop minion whose tier equals your current Shop tier costs 1 Gold less (floored at 0, through `offerBuyPrice`, so the coin and the buy agree).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Fortune: \"Minions of your Tier cost 1 less.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tierMinionsDiscount / ancientTierDiscount; reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-16 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-03",
    title: "Keshi × Ancient of War: a minion Discovered from a Triple Reward gains a random keyword",
    statement:
      "With the Ancient of War, a minion Discovered from ANY Triple Reward gains one random keyword it does not have from: Taunt, Ward, Rise, Flurry, Critical Strike, Execute, Stealth, Engraved. A Critical Strike gained this way rolls at 50% (the game's convention).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "War: \"Minions discovered from Triple Rewards gain a random effect. (pool: Taunt, Ward, Rise, Flurry, Critical Strike, Execute, Stealth, Engraved)\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tripleRewardPickKeyword / ancientOnDiscoverTaken; core minion.ts critChance default" },
    ],
    contentIds: ["discoverspell"],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCKESHI-07 (owner scope + text fix: only Keshi's Crown's rewards, shown in the Discover). Was: Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-04",
    title: "Keshi × Ancient of Genesis: at Tier 6, each option of a Crown Triple Reward has a 25% chance to be a Tier 7 minion",
    statement:
      "With the Ancient of Genesis, a Triple Reward from Keshi's Crown, opened at Shop tier 6 or higher, rolls each offered option: 25% to become a Tier 7 minion (distinct, with copies left, seeded). Other Triple Rewards are unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Genesis: \"Keshi's Crown may grant T7 units randomly. (At Tier 6) (25% chance per slot that a T7 shows up)\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts crownTier7 / ancientNoteDiscoverOpened; recruit.ts openDiscover" },
    ],
    contentIds: ["discoverspell"],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-05",
    title: "Keshi × Ancient of Time: Start of Turn gets a Beyond the Summit",
    statement:
      "With the Ancient of Time, each Start of Turn gets a Beyond the Summit to hand (full hand: none), on its own beat.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Time: \"Start of Turn: Get a Beyond the Summit.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotGetCard / batch6StartOfTurn" },
    ],
    contentIds: ["beyondsummit"],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-06",
    title: "Keshi × Ancient of Bonds: buying a minion of your Shop tier counts twice for the Crown",
    statement:
      "With the Ancient of Bonds, buying a minion whose tier equals your Shop tier banks its tier on Keshi's Crown twice (stacking with Wishbone). Spells and other tiers bank once.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Bonds: \"Buying a minion of your shop tier counts twice.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts crownTierBuyTimes / ancientCrownBuyTimes; reducer.ts keshiCrownBuy" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCKESHI-07",
    title: "Keshi × Ancient of War: minions Discovered from Keshi's Crown's rewards have a random keyword, shown on the offer",
    statement:
      "With the Ancient of War, a minion Discovered from a Triple Reward that KESHI'S CROWN gave gains one random keyword it does not have from: Taunt, Ward, Rise, Flurry, Critical Strike, Execute, Stealth, Engraved. Any other Triple Reward (a triple's) gives none. The keyword is rolled for every option as the Discover opens (seeded), is shown on each offered card, and is exactly the keyword the pick gets.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-16 (Keshi x War report, hero power tooltip screenshot)", quote: "this should say \"minions discovered from Keshi's Crown's rewards have a random keyword.\" this should also SHOW in the discover" },
      { kind: 'fix-pr', ref: "fix/discover-grant-preview: packages/sim/src/ancients.ts rollCrownPickKeywords / ancientShapeDiscoverPick; packages/sim/src/discoverPick.ts discoverOfferCard" },
    ],
    contentIds: ["discoverspell"],
    currentBehaviour: "Conforms as of 2026-11-16. Was: every Triple Reward's pick gained the keyword, rolled at the pick, so the Discover never showed it. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    example: "Keshi with War opens a Crown Triple Reward: the three options read e.g. Taunt, Engraved, Flurry on their cards, and the one you take arrives with that keyword. A normal triple's reward gives no keyword.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKeshi.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCQUILL-01",
    title: "Quillen × Ancient of Death: an Echo minion Discovered from Archive gains Rise",
    statement:
      "With the Ancient of Death, a minion with an Echo picked from an Archive payout Discover gains Rise.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Death: \"Echo minions discovered from Archive gain Rise.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveEchoGainsRise / ancientOnDiscoverTaken" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-05 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCQUILL-02",
    title: "Quillen × Ancient of Fortune: each Archive also gives +1 max Gold",
    statement:
      "With the Ancient of Fortune, each Archive use gives +1 max Gold, permanently (`maxGoldBonus`, above the natural cap).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Fortune: \"Archive grants +1 Max gold as well.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveMaxGold / ancientOnArchive" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCQUILL-03",
    title: "Quillen × Ancient of War: get a Paragon",
    statement:
      "With the Ancient of War, the moment it awakens you get a Paragon (hand first, the board when the hand is full). Once. It is the run's own season's Paragon.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "War: \"Get a Paragon.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickGetCard / batch6OnPick" },
    ],
    contentIds: ["n2_paragon", "s6_n2_paragon"],
    currentBehaviour: "Conforms. Since 2027-01-01 (Mike: \"Fix: Quillen + Ancient of War gives the old Paragon\") Season 1 gives its own 8/8 Paragon; before, it gave the older sets' 6/6.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: "R-ANCQUILL-04",
    title: "Quillen × Ancient of Genesis: Archive fills at 2",
    statement:
      "With the Ancient of Genesis, Archive pays out after 2 archived minions instead of 3 (one pick per type; any overflow stays banked).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Genesis: \"Archive only requires 2 minions.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveNeed / ancientArchiveNeed; reducer.ts archive branch" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCQUILL-05",
    title: "Quillen × Ancient of Time: Archive turns passive; Start of Turn gets a minion of your most common type",
    statement:
      "With the Ancient of Time, Archive cannot be used. Each Start of Turn gets a random minion of your most common board type (the run's pool, your Shop tier or lower), on its own beat. No typed minion or a full hand: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Time: \"Archive becomes: Start of Turn: Get a random minion of your most common type.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotTopTribeMinion / batch6StartOfTurn / ancientArchivePassive" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-06 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCQUILL-06",
    title: "Quillen × Ancient of Bonds: an Archive of 3 different types pays 2 Discovers",
    statement:
      "With the Ancient of Bonds, an Archive payout whose 3 types are all different opens 2 Discovers (each its own roll; the second queued). A repeated type pays 1.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Bonds: \"Archiving 3 different tribes grants 2 discovers.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts archiveDistinctDiscovers / ancientArchiveDiscovers; reducer.ts archive branch" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsQuillen.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCDISCO-01",
    title: "Disco Dan × Ancient of Death: Discover an Echo minion with Rise, locked until your next Shop upgrade",
    statement:
      "With the Ancient of Death, the moment it awakens you Discover an Echo minion (your tier or lower). The pick gains Rise and is locked in hand until your next Shop tier (no lock at Tier 6+). It is not a Setlist card.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Death: \"Discover an Echo card. It gains Rise and unlocks when you upgrade your shop. (Immediately unlocked if you are shop tier 6.)\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickDiscoverEchoLocked / batch6OnPick / ancientOnDiscoverTaken" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCDISCO-02",
    title: "Disco Dan × Ancient of Fortune: every copy of a Setlist card costs 1 Gold",
    statement:
      "With the Ancient of Fortune, any Shop offer that is a copy of one of your Setlist cards (the three turn-1 picks, recorded by card) costs at most 1 Gold (through `offerBuyPrice`).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Fortune: \"All copies of your setlist cards cost 1 gold.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts setlistPrice / ancientSetlistPrice / discoSetlist; reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCDISCO-05",
    title: "Disco Dan × Ancient of Time: End of Turn cuts the Shop upgrade by 3",
    statement:
      "With the Ancient of Time, each End of Turn the Shop upgrade costs 3 less (Tradesman's Time primitive, `eotUpgradeDiscount`).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Time: \"End of Turn: Reduce the cost of upgrading your Shop by 3.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotUpgradeDiscount / ancientRunTradesUpgrade" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCDISCO-06",
    title: "Disco Dan × Ancient of Bonds: Setlist cards Gild at 2 copies",
    statement:
      "With the Ancient of Bonds, a Setlist card Gilds at 2 copies (per card, `gildCopiesNeeded(run, cardId)`, shared by `checkTriples` and the Shop indicator). Every other card keeps the run's rule.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-10-27 (Ancients batch: Midas, Keshi, Quillen, Disco Dan)", quote: "Bonds: \"Setlist cards only require 2 copies to be Gilded.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts setlistGildAt; heroes.ts gildCopiesNeeded; reducer.ts checkTriples" },
    ],
    currentBehaviour: "Conforms (built 2026-10-27). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-10-27' },
  },
  {
    id: "R-ANCRASCAL-01",
    title: "Rascal × Ancient of Death: All In gains a use; Avenge (4) adds 1 Gold to All In",
    statement:
      "With the Ancient of Death, All In has 3 uses a game instead of 2, and Rascal has a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire adds 1 Gold to All In's NEXT payout (in the Shop right then; from combat at settle, a pulse per fire, Rune of Fury repeats). All In pays that Gold with its own, then it is spent.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Death: \"All In gains a use. Avenge (4): add 1 gold to All In.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeAllInGold / batchAShopDeath / batchAAfterCombat / ancientAllInExtra / ancientAfterAllIn; recruit.ts allInPayoutOf" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCRASCAL-02",
    title: "Rascal × Ancient of Fortune: All In gains a use and grows by 2 more Gold per turn",
    statement:
      "With the Ancient of Fortune, All In has 3 uses a game instead of 2 and pays 1 Gold plus 4 (its own 2, and 2 more) for every turn since its last use. The button tally, the text and the payout read one function (`allInPayoutOf`).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Fortune: \"All In gains a use and climbs by 2 per turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts allInGrowth / ancientAllInExtra; recruit.ts allInPayoutOf" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCRASCAL-03",
    title: "Rascal × Ancient of War: using All In gives your minions +2/+1 per Gold it pays",
    statement:
      "With the Ancient of War, each All In use gives every board minion +2/+1 for each Gold it paid, permanently, as one grant from the hero-power button.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "War: \"When you use All In, give your minions +2/+1 for each Gold it pays.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts allInBuffPerGold / ancientAfterAllIn; reducer.ts the allIn branch" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCRASCAL-04",
    title: "Rascal × Ancient of Genesis: All In also Discovers a minion of your Tier per 5 Gold it pays",
    statement:
      "With the Ancient of Genesis, each All In use also opens one Discover of a minion of exactly your current Shop tier for every 5 Gold it paid (rounded down; under 5 Gold: none). The Discovers queue.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Genesis: \"All In also Discovers a minion of your Tier for every 5 Gold it pays.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts allInDiscoverPerGold / ancientAfterAllIn" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-08 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCRASCAL-05",
    title: "Rascal × Ancient of Time: All In turns passive; Start of Turn: gain 4 Gold",
    statement:
      "With the Ancient of Time, All In is passive (it cannot be used) and every Start of Turn gains 4 Gold, on its own Start of Turn beat.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Time: \"All In becomes passive. Start of Turn: gain 4 Gold.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotGainGold / batchAStartOfTurn / ancientAllInPassive" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCRASCAL-06",
    title: "Rascal × Ancient of Bonds: spending Gold gives your left-most and right-most minions +2/+1",
    statement:
      "With the Ancient of Bonds, All In keeps working and every spend of 1 or more Gold (one spend, never per Gold) gives your left-most and right-most board minions +2/+1, permanently. A lone minion gains once. A free action spends nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Bonds: \"All In gains: Give your Left and Right-most minions +2/+1 when you spend gold.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spendGoldBuffsEdges / batchAOnSpendGold; reducer.ts spendGold" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-07 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRascal.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-01",
    title: "Gambler × Ancient of Death: Avenge (4) ends the Dice lock 1 turn sooner",
    statement:
      "With the Ancient of Death, Gambler has a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire ends the Dice lock 1 turn sooner (in the Shop right then; from combat at settle, a pulse per fire, Rune of Fury repeats). An unlocked Dice is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Death: \"Avenge (4): reduce the Dice lock by 1 turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeReduceDiceLock / reduceDiceLock / batchAShopDeath / batchAAfterCombat" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-02",
    title: "Gambler × Ancient of Fortune: Dice rolls 2 dice: gain both, lock for the lower",
    statement:
      "With the Ancient of Fortune, Dice rolls two seeded dice. You gain the Gold of both and Dice locks for as many turns as the lower die. The first die is the one a plain roll would make.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Fortune: \"Roll 2 dice. Gain both, and lock for the lower one.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceRollTwo / ancientDiceRollsTwo; reducer.ts the dice branch" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-05 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-03",
    title: "Gambler × Ancient of War: a Dice roll gives your minions +3/+3 per pip",
    statement:
      "With the Ancient of War, each Dice roll gives every board minion +3/+3 for each pip rolled, permanently, as one grant from the hero-power button.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "War: \"When you roll, give your minions +3/+3 for each pip.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceBuffPerPip / ancientAfterDice" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-04",
    title: "Gambler × Ancient of Genesis: Dice also casts Gamble with the same roll",
    statement:
      "With the Ancient of Genesis, each Dice roll also casts Gamble, and that Gamble uses the Dice roll as its die (no second die is drawn). It is a real cast: it counts as a spell cast.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Genesis: \"Dice also casts Gamble, using the same roll.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceCastsGamble / ancientAfterDice / ancientForcedGambleRoll; recruit.ts spellGambleTierPull" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-05",
    title: "Gambler × Ancient of Time: while Dice is locked, the first minion each turn costs 1 less",
    statement:
      "With the Ancient of Time, while Dice is locked the first minion bought each turn costs 1 Gold less (floored at 0, through `offerBuyPrice`, so the coin and the buy agree). The turn you roll counts as locked.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Time: \"While Dice is locked, your first minion each turn costs 1 Gold less.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts lockedFirstMinionDiscount / ancientLockedFirstDiscount; reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-06 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGAMBLER-06",
    title: "Gambler × Ancient of Bonds: a Dice roll Discovers a minion of the rolled Tier",
    statement:
      "With the Ancient of Bonds, each Dice roll also opens a Discover of a minion of exactly the rolled Tier, whatever your Shop tier.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Bonds: \"When you roll, Discover a minion of that Tier.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts diceDiscoverTier / ancientAfterDice" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-07 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGambler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPETE-01",
    title: "Pete × Ancient of Death: Avenge (3) gains a free Refresh",
    statement:
      "With the Ancient of Death, Pete has Tradesman's hero Avenge (3) on ONE running count of friendly deaths across the Shop and combat. Each fire banks a free Refresh (Rune of Fury repeats the combat half).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Death: \"Avenge (3): gain a free Refresh.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeFreeRefresh (reused) / ancientTradesShopDeath; QuestCombatMods.ancientRefreshAvenge" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPete.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPETE-02",
    title: "Pete × Ancient of Fortune: buying a Contrabanana minion gives a free Refresh",
    statement:
      "With the Ancient of Fortune, buying a Contrabanana minion (the offer Contrabanana upgraded, `ShopCard.banana`) banks one free Refresh. Any other buy banks nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Fortune: \"Buying a Contrabanana minion gives a free Refresh.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts contrabandBuyFreeRefresh / ancientOnContraband / ancientOnBananaBuy; reducer.ts the post-buy block" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPete.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPETE-03",
    title: "Pete × Ancient of War: Contrabanana minions gain a random keyword",
    statement:
      "With the Ancient of War, each Contrabanana minion gains one random keyword it lacks from Taunt, Ward, Rise, Flurry, Critical Strike, Execute and Engraved (seeded), never Stealth (off the list for now). It rides the Shop offer and the bought minion keeps it.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "War: \"Contrabanana minions gain a random keyword.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts contrabandKeyword / ancientOnContraband; reducer.ts upgradeRightmostOffer" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "ancient of war - remove stealth from that list for now" },
    ],
    currentBehaviour: "No Stealth since 2026-12-30. Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPete.test.ts"], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: "R-ANCPETE-06",
    title: "Pete × Ancient of Bonds: Contrabanana minions are of your most common type",
    statement:
      "With the Ancient of Bonds, a Contrabanana minion is drawn from the minions of your most common board type at the tier above. With no type on the board, or none of that type at that tier, it is the ordinary draw.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Bonds: \"Contrabanana minions are of your most common type.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts contrabandTopTribe / ancientContrabandPool; reducer.ts upgradeRightmostOffer" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPete.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-01",
    title: "Foreman Flint × Ancient of Death: Avenge (4) gets a random Dwarf",
    statement:
      "With the Ancient of Death, Foreman Flint has a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire puts a random Dwarf of your Shop tier or lower in hand (in combat a live grant, Rune of Fury repeats). A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Death: \"Avenge (4): get a random Dwarf.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeGrantTribeMinion / tribePool / batchAShopDeath; QuestCombatMods.ancientGorrAvenge" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-02",
    title: "Foreman Flint × Ancient of Fortune: the first Dwarf each turn is free",
    statement:
      "With the Ancient of Fortune, the first Dwarf bought each turn costs 0 Gold (`offerBuyPrice`'s free buy, the shared one-freebie-per-turn marker). Later Dwarves that turn cost the Company Rate.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Fortune: \"Your first Dwarf each turn is free.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts firstTribeBuyFree / ancientTribeFirstFree; reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-03",
    title: "Foreman Flint × Ancient of War: Start of Combat: Dwarves gain +1/+1 per Dwarf bought this game",
    statement:
      "With the Ancient of War, at Start of Combat every friendly Dwarf gains +1/+1 for each Dwarf bought this game (counted from the start of the run), a combat buff. Minions that are not Dwarves gain nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "War: \"Start of Combat: give your Dwarves +1/+1 for each Dwarf bought this game.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socBuffTribePerBought / batchAOnBuy / batchACombatMods; QuestCombatMods.ancientSocBuffAll (tribe)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-04",
    title: "Foreman Flint × Ancient of Genesis: the first Refresh each turn is filled with Dwarves",
    statement:
      "With the Ancient of Genesis, the first Refresh each turn draws only Dwarves. Picked mid-turn, the next Refresh that turn is that Refresh. A tier with no Dwarf left falls back to the ordinary draw.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Genesis: \"Your first Refresh each turn is filled with Dwarves. if this triggers mid-turn, the next refresh would trigger this.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts firstRefreshTribe / ancientFirstRefreshTribe; reducer.ts the roll branch; shop.ts rollTribe" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-05",
    title: "Foreman Flint × Ancient of Time: End of Turn: minions gain +3/+3 per Dwarf bought this turn",
    statement:
      "With the Ancient of Time, at End of Turn every board minion gains +3/+3 for each Dwarf bought this turn, permanently, one itemized step per Dwarf. Buys made before the pick that turn count.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Time: \"End of Turn: give your minions +3/+3 for each Dwarf you bought this turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotBuffPerTribeBuy / ancientRunAyseTime (the shared virtual End-of-Turn entry)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCFLINT-06",
    title: "Foreman Flint × Ancient of Bonds: buying a Dwarf gives your other Dwarves +2/+2",
    statement:
      "With the Ancient of Bonds, buying a Dwarf gives every OTHER Dwarf on your board +2/+2, permanently. The bought Dwarf and minions that are not Dwarves gain nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Bonds: \"When you buy a Dwarf, give your other Dwarves +2/+2.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tribeBuyBuffsOthers / batchAOnBuy" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsFlint.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-01",
    title: "Juggler × Ancient of Death: Avenge (4) gets a Carnival Coin",
    statement:
      "With the Ancient of Death, Juggler has Gildmaster's hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat. Each fire puts a Carnival Coin in hand (in combat a live grant, Rune of Fury repeats).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Death: \"Avenge (4): get a Carnival Coin.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeGrantCard (reused) / ancientHeroAvengeShopDeath; QuestCombatMods.ancientGorrAvenge" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-02",
    title: "Juggler × Ancient of Fortune: Carnival Coins give 3 Gold",
    statement:
      "With the Ancient of Fortune, a Carnival Coin gives 3 Gold instead of 1, and its text prints 3 on every surface.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Fortune: \"Carnival Coins give 3 Gold.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts coinGold / ancientCoinGold / carnivalCoinLive; recruit.ts castSpell + spellDisplayText" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-14 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-03",
    title: "Juggler × Ancient of War: each Coin cast improves later Coin buffs by +1/+1",
    statement:
      "With the Ancient of War, each Carnival Coin cast improves the buff of every LATER Carnival Coin by +1/+1 (Rune of Mastery repeats the improvement). The Coin's text prints its live buff.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "War: \"Each Coin you cast improves future Coin buffs by +1/+1.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts coinCastImproves / ancientOnCoinCast / ancientCoinBonus; recruit.ts spellBuffAll + castSpell" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-04",
    title: "Juggler × Ancient of Genesis: a Carnival Coin every 2 minions bought",
    statement:
      "With the Ancient of Genesis, Carnival Coin pays every 2 minions bought instead of every 3. The button tally and the text print the live count.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Genesis: \"Get a Carnival Coin every 2 minions you buy.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts coinEvery / ancientCoinNeed; reducer.ts jugglerBuy" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-05",
    title: "Juggler × Ancient of Time: the first 2 minions bought each turn also give a Coin",
    statement:
      "With the Ancient of Time, each of the first 2 minions bought each turn also gives a Carnival Coin, on top of the every-3 Coin. A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Time: \"The first 2 minions you buy each turn also grant a Carnival Coin.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts firstBuysGrantCoin / batchAOnBuy" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-15 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCJUGGLER-06",
    title: "Juggler × Ancient of Bonds: a minion of your most common type counts twice",
    statement:
      "With the Ancient of Bonds, buying a minion of your most common board type counts twice toward Carnival Coin. A count past the payout carries over.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch A: Rascal, Gambler, Pete, Foreman Flint, Juggler)", quote: "Bonds: \"Buying a minion of your most common type counts twice for Carnival Coin.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts topTribeBuyCountsTwice / ancientCoinBuyCount; reducer.ts jugglerBuy" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-SOULKEEPER-POOL-01",
    title: "Underdweller's Soulkeeper pool has one entry per death, and Rise deaths count",
    statement:
      "Soulkeeper Discovers from every death in the last combat, either side, one entry per death: a minion that died twice is in the pool twice (twice as likely to be offered). A death that was followed by Rise or Rebirth still counts. The offered options stay distinct cards.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-14 (Underdweller pool fix)", quote: "minions that rise still count, because the minion still dies and then rises. Also duplicate deaths should count" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts diedLastCombat / soulkeeper branch; packages/sim/src/ancients.ts lastCombatDeaths (includeRise)" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-14). It used to skip Rise deaths and merge repeat deaths into one entry.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroesBatchAug16.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCUNDER-01",
    title: "Underdweller × Ancient of Death: a Soulkeeper minion with an Echo gains Rise",
    statement:
      "With the Ancient of Death, the minion picked from a Soulkeeper Discover gains Rise when it has an Echo, permanently. A pick without an Echo does not.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Death: Soulkeeper minions with an Echo gain Rise." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts soulkeeperEchoGainsRise / ancientMarkSoulkeeperDiscover / ancientOnDiscoverTaken" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCUNDER-02",
    title: "Underdweller × Ancient of Fortune: Soulkeeper costs 0 Gold",
    statement:
      "With the Ancient of Fortune, Soulkeeper costs 0 Gold (the pairing's power override). It is still once per turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Fortune: Soulkeeper costs 0 Gold." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.underdweller.fortune (power: { cost: 0 })" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCUNDER-03",
    title: "Underdweller × Ancient of War: a Soulkeeper minion keeps the stats and keywords it died with",
    statement:
      "With the Ancient of War, every true death of a fight (both sides) is recorded as the body died: its Attack, its max Health and its keywords. "
      + "A Soulkeeper pick arrives with the first recorded body of its card: that Attack, that Health and those keywords, on a plain (never Gilded) card. "
      + "A Rise or Rebirth the body had already spent is not handed back. A fight fought before War was picked has no record, so its picks are the plain card.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "War: Soulkeeper minions keep the stats and keywords they died with." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts deathWatchers (ancientGraves); packages/sim/src/ancients.ts soulkeeperOnTaken" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCUNDER-04",
    title: "Underdweller × Ancient of Genesis: Soulkeeper also gives a plain copy of a minion not picked",
    statement:
      "With the Ancient of Genesis, after the Soulkeeper pick lands, a plain copy of one of the other options (random, seeded) also arrives: hand first, the board when the hand is full. A single option gives nothing extra.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Genesis: Soulkeeper also gets a plain copy of a minion you didn’t pick." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts soulkeeperExtraCopy / ancientAfterDiscoverTaken" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCUNDER-05",
    title: "Underdweller × Ancient of Time: after combat, a plain copy of the first enemy minion that died",
    statement:
      "With the Ancient of Time, the first enemy minion to truly die in a fight (a Rise or Rebirth first death does not count) comes home as a plain copy when the fight ends, shown live. No enemy death: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Time: After combat: get a plain copy of the first enemy minion that died." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientFirstFoeDeathCopy (deathWatchers, finishLastDeathCopy)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCUNDER-06",
    title: "Underdweller × Ancient of Bonds: a copy of a minion you control gives both +8/+8, improving",
    statement:
      "With the Ancient of Bonds, a minion that arrives in your hand (a buy, a Discover, a grant, a combat copy at settle) and shares its card with a minion on your board gives that card and the left-most matching board minion +X/+X, permanently. "
      + "X starts at +8/+8 and improves by +8/+8 after each trigger. Gilded and plain copies of a card match each other. A triple's Gilded result and a summon are not arrivals, but the copy that completes the triple is (R-ANCUNDER-07).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Bonds: When you get a copy of a minion you control, give both copies +2/+2 and improve this." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts copyOfControlledBuffImproves / ancientOnCardsGained (the reducer's action boundary)" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "underdweller: armor to 23, ancient of bonds buff to +8/+8, improves by 8/8" },
    ],
    currentBehaviour: "+8/+8 improving by 8 since 2026-12-30 (was 2). Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsUnderdweller.test.ts"], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: "R-ANCMEMB-01",
    title: "Membrance × Ancient of Death: a Memory minion with an Echo gains Rise",
    statement:
      "With the Ancient of Death, a Shop offer Memory made carries Rise when its card has an Echo, and buys in with it, permanently.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Death: Memory minions with an Echo gain Rise." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts memoryEchoGainsRise / ancientOnMemoryOffers" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMEMB-02",
    title: "Membrance × Ancient of Fortune: Memory minions cost 2 Gold",
    statement:
      "With the Ancient of Fortune, each Shop offer Memory made costs 2 Gold (the offer's own price, so a later Refresh is back to normal).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Fortune: Memory minions cost 2 Gold." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts memoryPrice / ancientOnMemoryOffers" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMEMB-03",
    title: "Membrance × Ancient of War: Memory minions are exact copies and cost 4 Gold",
    statement:
      "With the Ancient of War, each Memory offer is an exact copy of the opponent's minion as it stood at the start of that combat: its Attack, Health, keywords and Gilded state. It costs 4 Gold. Your own Shop buffs still apply on top when it is bought.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "War: Memory minions are exact copies, but cost 6 gold." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts memoryExact / ancientOnMemoryOffers" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "membrance -> armor to 20, ancient of war to 4 cost instead of 6 cost," },
    ],
    currentBehaviour: "4 Gold since 2026-12-30 (was 6). Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: "R-ANCMEMB-04",
    title: "Membrance × Ancient of Genesis: the first Memory minion bought each turn comes with a plain copy",
    statement:
      "With the Ancient of Genesis, the first minion you buy from a Memory Shop each turn also gives a plain copy of it to hand (hand full: none). A minion that is not a Memory offer neither pays nor spends it.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Genesis: The first minion you buy from Memory each turn comes with a plain copy." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts memoryFirstBuyCopy / batchCOnBuy; state.ts ShopCard.memory" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMEMB-05",
    title: "Membrance × Ancient of Time: Start of Turn, a plain copy of a random minion from the last opponent's board",
    statement:
      "With the Ancient of Time, each Start of Turn gives a plain copy of a random minion (seeded) from your last opponent's opening board, on its own beat. No combat yet or a full hand: nothing. Memory itself is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Time: Start of Turn: get a plain copy of a random minion from your last opponent’s board." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotCopyLastFoe / batchCStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMEMB-06",
    title: "Membrance × Ancient of Bonds: buying a copy of a minion you control gives Gilded minions +5/+5",
    statement:
      "With the Ancient of Bonds, buying a minion whose card stood on your board before the buy (Gilded or plain) gives every Gilded minion on your board +5/+5, permanently. Any Shop buy counts, not only Memory's.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Bonds: When you buy a copy of a minion that you control, give your Gilded minions +5/+5." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts buyControlledBuffsGilded / batchCOnBuy; reducer.ts (the post-buy block's `controlled`)" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-18 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMembrance.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-01",
    title: "Gorun × Ancient of Death: a dying friendly minion gives its Attack to a random friendly minion",
    statement:
      "With the Ancient of Death, when a friendly minion dies its Attack goes to one random other friendly minion. In combat it is a combat buff on a living minion, on its own beat (a Rise death counts). In the Shop it is permanent.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Death: When a friendly minion dies, give its Attack to a random friendly minion." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts deathWatchers (ancientDeathGivesAttack); packages/sim/src/ancients.ts gorunShopDeath" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-11 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-02",
    title: "Gorun × Ancient of Fortune: every 5 attacks, 1 Gold next turn",
    statement:
      "With the Ancient of Fortune, friendly attacks fill one running count that carries across fights. Every 5th attack banks 1 Gold for the next Shop, pulsed live. The power text prints the attacks still needed, live through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Fortune: Every 5 attacks, gain 1 Gold next turn." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientAttackGold; packages/sim/src/ancients.ts attacksGold / batchCAfterCombat" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-17 by R-ANCFORT-GORUN-01 (the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-03",
    title: "Gorun × Ancient of War: Blade Mastery also gives the same Health",
    statement:
      "With the Ancient of War, each Blade Mastery grant gives the attacker the same amount of Health as Attack, for the fight. The owner's alternative (the first attacker keeps its bonus permanently) is not built.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "War: Blade Mastery also gives the same Health." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientBladeHealth (the Blade Mastery grant)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-04",
    title: "Gorun × Ancient of Genesis: Start of Combat, the two left-most minions gain Ward and Flurry",
    statement:
      "With the Ancient of Genesis, at Start of Combat your two left-most living minions gain Ward and Flurry for that combat. The Shop board is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Genesis: Start of Combat: Your two left-most minions gains Ward and Flurry." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientSocWardFlurry" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-05",
    title: "Gorun × Ancient of Time: Start of Combat, each minion gains Blade Mastery once",
    statement:
      "With the Ancient of Time, at Start of Combat every living friendly minion gains the current Blade Mastery grant once. It is not an attack: the attack count and the improve step do not move.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Time: Start of Combat: each of your minions gains Blade Mastery once." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientSocBlade / bladeGrantOf" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCGORUN-06",
    title: "Gorun × Ancient of Bonds: the next attacker also gets the last attacker's Blade Mastery bonus",
    statement:
      "With the Ancient of Bonds, each friendly attacker also gains the Blade Mastery grant the previous friendly attacker earned, for the fight. Only that attacker's own grant is passed on, never a passed one, so the bonus cannot chain upward.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Bonds: When a minion attacks, your next attacker also gets its bonus." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientBladeBonds / bladeBondsCarry" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorun.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-00",
    title: "Mimic's Ancient pairings are always on, whatever power it wields",
    statement:
      "A Mimic's Ancient pairing is Mimic's own (`ancientPairingHeroId` returns the Mimic), whatever power it wields that turn, and it never reads the wielded power's pairing. "
      + "Every other hero still follows the held power (R-HERO-POWER-REPLACED-02). Death, Fortune, War and Bonds run Soren's, Robin's, Emissary's and Gorr's powers as extra passives through those powers' own code, so they stack with a wielded copy of the same power.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "this is exactly soren's hero power, but picks the left-most echo automatically" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientPairingHeroId" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-01",
    title: "Mimic × Ancient of Death: Start of Combat, Reclaim the left-most Echo minion",
    statement:
      "With the Ancient of Death, at Start of Combat your left-most living minion with an Echo is marked for Soren's Reclaim, which destroys it (a true death: its Echo fires) and resummons an exact copy when there is room. A minion a wielded Reclaim also marked is Reclaimed once. No Echo minion: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Death: Start of Combat: Destroy your left-most echo minion, and re-summon it when you have space." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts socReclaim (ancientAutoReclaim)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-02",
    title: "Mimic × Ancient of Fortune: each minion sold gains 1 Gold next turn",
    statement:
      "With the Ancient of Fortune, every sale banks 1 Gold for next turn through Spoils' own sale hook (`bankSpoils`). It stacks with a wielded Spoils (2 Gold per sale).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Fortune: For each minion you sell, gain 1 Gold next turn." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts bankSpoils; ancients.ts ancientSpoilsPassive" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-03",
    title: "Mimic × Ancient of War: Start of Combat, United Front for every spell cast this game",
    statement:
      "With the Ancient of War, at Start of Combat one friendly minion of each type gains +1/+1 for every spell cast this GAME (the run-lifetime count, so casts made before the Ancient was picked count), for that combat. "
      + "It fires United Front's own base block a second time and reads none of Emissary's Ancient pairings.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "needs to adjust retroactively so it's +x/+y based on spells cast this GAME so far already" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts (the United Front block, ancientUnitedFront); packages/sim/src/ancients.ts batchCCombatMods" },
    ],
    currentBehaviour: "SUPERSEDED 2026-11-16 by R-ANCPASS2-20 (Ancient pass 2: the pairing changed). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag). Combat only, like every Ancient Start of Combat effect.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-04",
    title: "Mimic × Ancient of Genesis: Mimicry is pressed, once per turn, and offers 4 powers",
    statement:
      "With the Ancient of Genesis, the Start of Turn power Discover no longer opens by itself. Each turn starts with Mimicry in the power slot as a pressable, untargeted, free power; pressing it opens a Discover of 4 powers, and the pick is wielded for the rest of that turn and arrives ready. "
      + "The turn the Ancient is picked keeps the power already wielded.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Genesis: Mimic has 4 options and no longer happens automatically. Can be activated once per turn." },
      { kind: 'code', ref: "packages/sim/src/reducer.ts (the `mimic` hero-power branch, the turn setup, mintPowerOffer); ancients.ts ancientMimicManual" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-05",
    title: "Mimic × Ancient of Time: Start of Turn, a plain copy of a minion that died last combat",
    statement:
      "With the Ancient of Time, each Start of Turn gives a plain copy of a random minion (seeded) that truly died in the last combat, from either side (Soulkeeper's pool), on its own beat. Nothing died or a full hand: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Time: Start of Turn: Get a plain copy of a minion that died last combat." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotCopyLastCombatDeath / lastCombatDeaths / batchCStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMIMIC-06",
    title: "Mimic × Ancient of Bonds: buy 3 minions in a turn, get a plain copy of one",
    statement:
      "With the Ancient of Bonds, the 3rd minion bought in a turn gives a plain copy of a random one of the three, through Four Peat's own code (`gorrQuestBuy`). It stacks with a wielded Four Peat (one more copy).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch C: Underdweller, Membrance, Gorun, Mimic)", quote: "Bonds: When you buy 3 minions in a turn, get a plain copy of one of them at random." },
      { kind: 'code', ref: "packages/sim/src/reducer.ts gorrQuestBuy; ancients.ts ancientFourPeatPassive" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMimic.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-HERO-POWER-REPLACED-01",
    title: "A replaced hero power stops working; the new power works",
    statement:
      "When a run's hero power is replaced (Power Shifter, Mimic's pick, Void's picks), the old power's passive effects end "
      + "and the new power's apply, in every phase. Behaviour reads the WIELDED power in slot 0 and slot 1, never the hero's "
      + "native power: Foreman Flint who Power Shifts Company Rate away pays the normal price for Dwarves, and any hero who "
      + "gains Company Rate gets Dwarves at 2 Gold. The same holds for the Gild count, Juggler's Carnival Coin text, the bots' "
      + "power choice and the Start of Turn hero beat's label. The passives first left native here (Drakko's and Chronos' "
      + "quests, Runesmith's / Guardian's forge and its discount, Ancients pairings) follow the held power too since the "
      + "owner's 2026-11-01 ruling: see R-HERO-POWER-REPLACED-02. Turn-1 identity setups stay native.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-01 (Flint + Power Shifter)", quote: "foreman flint played power shifter but dwarves still cost 2 for him. please make sure when a hero replaces their hero power that their existing hero power gets replaced." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts heroOfferPrice; packages/sim/src/bots/policy.ts heroPowerAction; packages/sim/src/productionBots/visibleState.ts; packages/sim/src/reducer.ts heroSource; packages/ui/src/Recruit.tsx gildNeedOf / juggler / Auctioneer FX" },
    ],
    currentBehaviour: "Conforms (built 2026-11-01). Before: `heroOfferPrice` read `getHero(heroId).power`, so Flint kept 2-Gold Dwarves after a Power Shifter and an adopter of Company Rate never got them.",
    example: "Flint casts Power Shifter and takes Nadja's power: a Dwarf in the Shop costs 3 Gold again.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroPowerReplaced.test.ts"], lastVerifiedAt: '2026-11-01' },
  },
  {
    id: "R-HERO-POWER-REPLACED-02",
    title: "Hero quests, forges, forge discounts and Ancients pairings follow the held power",
    statement:
      "The passives that used to run on the hero's own clock follow the WIELDED power (slot 0 or Void's slot 1). "
      + "Drakko's Drumline and Chronos' Timelapse count buys only while held: shifting the power away freezes progress and "
      + "the quest never pays out; a hero who gains the power runs it from 0 (progress only moves while held, so a power "
      + "found again resumes where it stopped) and completion spends the holding slot's own latch. Runesmith's turn-5 forge "
      + "opens for whoever holds Forgemaster on turn 5, on that power's latch. Guardian's turn-8 Epic forge (booked at "
      + "createRun or on adoption, flagged `heroEpicForgeBooked`) is dropped when Runeguard is not held on the turn it comes "
      + "due; another booking for that turn (Rune of the Epic Forge) still opens. The every-forge discount applies while "
      + "either power is held in either slot. Ancients pairings key on the hero whose power holds slot 0 "
      + "(`ancientPairingHeroId`), and a pairing's power reshape applies only while the power it was picked for "
      + "(`powerOverrideFor`) holds slot 0. Recorded replays are state replays and are unaffected; a save without "
      + "`heroEpicForgeBooked` / `powerOverrideFor` reads as the native hero's.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-01 (follow-up to R-HERO-POWER-REPLACED-01)", quote: "please make sure when a hero replaces their hero power that their existing hero power gets replaced." },
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-01: owner ruling picking all four left-native exceptions (Drakko/Chronos quests, Runesmith/Guardian forge visits, the forge discount, Ancients pairings) to follow the held power" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts drakkoQuestBuy / chronosQuestBuy / advanceCombat forges / applyHeroForgeDiscount / heroEpicForgeBooked; packages/sim/src/heroes.ts powerHolderId / activePowers; packages/sim/src/ancients.ts ancientPairingHeroId" },
    ],
    currentBehaviour: "Conforms (built 2026-11-01). Before: the quests keyed on `heroId`, Guardian's booking opened regardless of the held power, the discount read the native power, and Ancients pairings read `heroId`.",
    example: "Drakko at 5/6 Shout buys casts Power Shifter for Nadja's power: further Shout buys do nothing and Drakko never arrives.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroPowerHeldPassives.test.ts"], lastVerifiedAt: '2026-11-01' },
  },
  {
    id: "R-DUOS-PRIESTESS-01",
    title: "Priestess is Duos only; Passaria is a 2 Gold effect pass of a non-Gilded Shop or board minion",
    statement:
      "A hero flagged `duosOnly` is offered only by a team mode's deal and re-roll (Versus Duos, Ranked Duos): never in solo, "
      + "Group, Practice, generated seats or the Mimic / Void / Power Shifter pools. Priestess starts with 14 Armor. Her power, "
      + "Passaria, costs 2 Gold, once per turn, and sends a non-Gilded minion in the Shop or on your board through the effect "
      + "pass (`passMinionToTeammate`, Handout's body): it counts as a pass, counts toward the 10 per round, and waits for room "
      + "at a full teammate hand (R-DUOS-EFFECT-PASS-QUEUE-01). No legal target, no teammate or too little Gold spends nothing. "
      + "A room refusal gives back the minion, the Gold and that turn's charge, once. `passariaTarget` is the one legality "
      + "answer for the reducer, the aim and the button.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-04", quote: "Priestess - 14 armor, Passaria -> 2g pass a non-golden minion to your teammate." },
      { kind: 'code', ref: "packages/sim/src/heroes.ts HeroDef.duosOnly / playableHeroes; packages/sim/src/recruit.ts passariaTarget / passMinionToTeammate; packages/sim/src/duosPass.ts refundDuosPass; workers/versus/src/core/groupMatch.ts dealGroupOffers" },
    ],
    currentBehaviour: "Built 2026-11-04.",
    example: "Ann, as Priestess, spends 2 Gold on a Shop minion: it leaves the Shop and lands in Amy's hand. Amy's hand is full, so it waits until she plays a card.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroPriestess.test.ts", "workers/versus/test/uniqueHeroes.test.ts"], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: "R-DUOS-PRIESTESS-GOLD-01",
    title: "Passaria costs exactly 2 Gold in total; the pass itself is free",
    statement:
      "One Passaria takes exactly 2 Gold from the sender, from a board or a Shop target: no 1 Gold pass fee and no buy cost. "
      + "The outbox entry records `paid: 2`, and a room refusal returns exactly that. While its aim is armed no hand card can be "
      + "picked up, so the aim cannot end as the separate 1 Gold drag pass. A later drag pass of another card is its own pass "
      + "at its own 1 Gold.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-04", quote: "passaria should not cost an additional gold to pass, it should pay the 2g and that's it" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts heroPower passaria; packages/sim/src/duosPass.ts recordSpellPass / refundDuosPass; packages/ui/src/versus/duosPassUi.ts passariaAimHoldsHand" },
    ],
    currentBehaviour: "Conforms. The press itself always charged 2. Built 2026-11-04: the hand-drag block under the aim, and the store-level Gold test.",
    example: "Ann has 10 Gold and uses Passaria on a Shop minion: she has 8 Gold, and the minion is in Amy's hand.",
    enforcement: { kind: 'scenario', refs: ["packages/ui/src/passariaGold.test.ts"], lastVerifiedAt: '2026-11-04' },
  },
  {
    id: "R-DUOS-MAGICIAN-01",
    title: "Magician is Duos only; the third Shop buy fires the Magic Hat: the teammate gets a copy of a random one of the three cards, twice per turn",
    statement:
      "Magician is a `duosOnly` hero with 8 Armor and the passive Magic Hat. Every card bought from the Shop counts one "
      + "and goes into the hat as it was bought (a minion, a spell, a re-bought displaced minion; a Starform counts and "
      + "puts no card in); nothing else does. The count carries across turns and stops at 3. The buy that fills the hat "
      + "fires it at once: the teammate gets a copy of ONE card in the hat, picked uniformly at random (minions and spells "
      + "alike, no preference) by one seeded draw off the run cursor, and the hat is emptied (count 0). The copy is the card "
      + "as it was bought (Golden only if it was): what the Magician later does with the cards they keep (play, sell, buff, "
      + "triple) never changes or cancels it. At most 2 copies a turn: past the cap buys still go in up to 3 and stop, and "
      + "a full capped hat fires on the first buy of a later turn from the cards it already holds (that buy then starts "
      + "the next hat); nothing runs at the turn flip. The copy rides the pass channel as an effect pass that returns "
      + "nothing (`via: 'sale'`, `hat`): free, never refused for a full hand, dropped on a room refusal. It is not a pass "
      + "for any pass watcher on either run. On screen the copy's face rises out of the Magic Hat hero power button and "
      + "the pass stream leaves from there (never from a Shop card), and the teammate's screen plays the pass arrival. The "
      + "Magician says one of five lines as it fires; the teammate hears the same line (it is a pure function of the copy's "
      + "uid, which rides the pass row), once per copy on any screen. The power prints its live count, shows it on its "
      + "counter badge, and wears the ready call in the Shop while the next buy would send the copy (one buy short of "
      + "full, or a full hat a new turn has uncapped). `magicHatView` is the one read for the buy, the text, the badge and "
      + "the glow. A reload's restore counts each copy the server holds against the turn and empties the hat, so a reload "
      + "never yields a third copy in one turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10", quote: "Create new duos hero: magician - 8 armor, magic hat - when you buy 5 cards, your hat is activated. The next card you buy, your teammate gets a copy of it." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10", quote: "Add a twice per turn max to magician" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10", quote: "Add a counter for magician and when it activates, the hero power should get an obvious animation / glow that it's going to fire. You can use the hero power ready animation for this" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10", quote: "Make sure the pass animation fires when this happens too" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-12", quote: "Change magician to be 3 buys, and it passes a random minion from those 3 buys, so the pass will come from his hat hero power instead of the minion bought area" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-12", quote: "The hat can send spells too, it's whatever 3 cards were 'put in his hat' so to speak" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-12", quote: "Come up with 5 different pass lines that he can randomly say when triggering his hero power. The teammate should hear these lines too." },
      { kind: 'code', ref: "packages/sim/src/magicHat.ts magicHatBuy / fireHat / magicHatView / restoreMagicHatSend; packages/sim/src/state.ts magicHatCards; packages/sim/src/reducer.ts the buy branches, receivePass, restoreEffectPass; packages/sim/src/duosPass.ts duosWireOf; packages/ui/src/magicHatUi.ts; packages/ui/src/versus/passLob.ts passFlightOf / playEntryFlight; packages/ui/src/versus/hatSend.tsx; packages/ui/src/versus/hatLines.ts" },
    ],
    currentBehaviour: "Built 2026-11-10 as 5 buys then the next card bought; rebuilt 2026-11-12 as 3 buys and a random one of the three, leaving from the hat. Open owner call: what a hat that filled past the per-turn cap does (built: it fires on the first buy of a later turn, from the cards it holds).",
    example: "Ann, as Magician, buys a minion and a spell: her counter reads 2/3 and her hat glows. She buys a third card: she keeps all three, one of them (it may be the spell) rises out of her hat and a copy lands in Amy's hand. Her counter reads 0/3.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroMagician.test.ts", "packages/ui/src/magicHat.test.tsx", "packages/ui/src/versus/hatLines.test.ts"], lastVerifiedAt: '2026-11-12' },
  },
  {
    id: "R-HERO-PICK-CLEAN-01",
    title: "A hero pick leaves nothing behind on screen",
    statement:
      "Once a hero is picked in Hero Select, nothing of the other offers stays on screen (their difficulty words included), and "
      + "the chosen hero's art never shows a square corner outside the portrait ring: the travelling card's art fades as the "
      + "round portrait takes over, and the portrait is held to a soft circle the size of its ring before the ring flashes in.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-07", quote: "when selecting a hero, these remain. they shouldnt. theres also a moment where the art corners show outside the portrait frame" },
      { kind: 'code', ref: "packages/ui/src/hero-select/heroSelectPh.css (A PICK LEAVES NOTHING BEHIND); packages/ui/src/hero-select/HeroSelectCeremony.tsx pre-flash portrait mask" },
    ],
    currentBehaviour: "Conforms from 2026-11-07 in the party home look (the shipped look). The leftover labels did not reproduce on a 1920x1080 desktop; the CSS hide is a guard for the owner's layout.",
    enforcement: { kind: 'scenario', refs: ["packages/ui/src/hero-select/heroPickClean.test.ts"], lastVerifiedAt: '2026-11-07' },
  },
  {
    id: 'R-HS-POWER-STATS-01',
    title: 'Hovering a hero banner keeps its Health and Armor in view',
    statement:
      'On Hero Select, when you hover (or focus, or tap) a hero banner and its Hero Power takes over the cloth, the hero\'s Health and Armor '
      + 'stay visible at the top of the banner, so the description never hides how much Health and Armor the hero starts with.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-08, screenshot of a hovered hero banner', quote: 'i want the health and armor to still show on the hero power description' },
      { kind: 'fix-pr', ref: 'feat/hero-power-keeps-stats: packages/ui/src/HeroSelect.tsx (.hcstats-top), hero-select/heroSelectPh.css' },
    ],
    currentBehaviour: 'Conforms from 2026-11-08 (feat/hero-power-keeps-stats). Before, the Health and Armor faded out with the hero name while the Hero Power showed.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hero-select/heroSelectPh.test.tsx'], lastVerifiedAt: '2026-11-08' },
  },
  {
    id: "R-POWER-PICK-INFO-01",
    title: "A hero-power Discover option shows its cost, its Active/Passive usage and its live text",
    statement:
      "Every option in a hero-power Discover (Mimic's turn pick, Void's two picks, the Power Shifter spell) tells the "
      + "player what the pick will be, read off the run the pick produces: an ACTIVE power wears a Gold coin with the price "
      + "it costs on the pick turn (0 when free; a re-basing price clock reads its post-adoption price), a PASSIVE power "
      + "wears no coin, and the rules text leads with the usage tag (Passive / Active · once per turn / once per game / "
      + "N uses left / already used / unlocks turn N / locked) followed by the live text the hero panel prints after the pick.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-03 (Mimic power pick)", quote: "for the hero, Mimic, there's currently no way to know how much the hero power that you are selecting either costs money or not, whether the hero power is active or passive." },
      { kind: 'code', ref: "packages/ui/src/discoverEntrance/powerOffer.ts previewPowerPick / powerUsage / powerOfferCards; packages/ui/src/Recruit.tsx PowerOverlay" },
    ],
    currentBehaviour: "Conforms (built 2026-11-03). Before: the option card showed only the printed name and text, with no coin and no usage tag.",
    example: "Mimic is offered Goldspring and Robin's power: Goldspring wears a 3 coin and reads 'Active · once per turn.', Robin's reads 'Passive.' with no coin.",
    enforcement: { kind: 'scenario', refs: ["packages/ui/src/discoverEntrance/powerPickInfo.test.ts"], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-HS-POWER-STATS-02',
    title: 'The hover face\'s Health and Armor stand on a navy fade',
    statement:
      'On the hero select flag\'s hover face, the top of the Hero Power art fades down from the cloth\'s navy behind the Health and '
      + 'Armor, so they stay easy to read on any art. The fade comes and goes with those stats.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-08, Forgemaster hover screenshot', quote: 'lets make the hero power fade from navy to make the health and armor easier to see' },
      { kind: 'fix-pr', ref: 'feat/hero-power-top-fade: packages/ui/src/hero-select/heroSelectPh.css (.hcstats-top::before)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-08 (feat/hero-power-top-fade): a static navy gradient on the hover stats row\'s ::before, full flag width from the flag top, riding the row\'s opacity crossfade.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hero-select/heroSelectPh.test.tsx'], lastVerifiedAt: '2026-11-08' },
  },
  {
    id: 'R-HS-POWER-STATS-03',
    title: 'The hover stats fade is a flat band, whatever the Health look',
    statement:
      'The navy fade behind the hero select flag\'s hover Health and Armor is a straight, level band across the top of the flag in every '
      + 'Health look. A look that styles the Health pill (such as the gem look\'s studs) never tilts, borders or resizes that fade.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-09, hover screenshot of a diagonal band', quote: 'there is also a visual bug/issue when hovering the hero flag. this is meant to fade horizontally to help show the health and armor' },
      { kind: 'fix-pr', ref: 'fix/hs-hover-fade-gem: packages/ui/src/hero-select/heroSelectPh.css (.hcstats-top::before resets the gem stud)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-09 (fix/hs-hover-fade-gem). Before it, with the gem Health look on, healthPills.css gave the fade a rotate(45deg), border and shadow, so it drew as a diagonal band.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hero-select/heroSelectPh.test.tsx'], lastVerifiedAt: '2026-11-09' },
  },
  {
    id: 'R-HS-PICK-REST-FACE-01',
    title: 'The picked hero\'s flag keeps its name, Health and power until it dissolves',
    statement:
      'After a hero is picked, the flag that travels into the ceremony keeps showing the hero\'s name, Health / Armor and Hero Power '
      + 'until the flag itself dissolves into the portrait. Where the cursor happens to be never switches it to the hover face.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-09, card vs ceremony screenshots', quote: 'this section does not follow into the hero select ceremony' },
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-09, choosing between options', quote: 'Stay until dissolve' },
      { kind: 'fix-pr', ref: 'fix/hs-hover-fade-gem: packages/ui/src/hero-select/heroSelectPh.css (.hsc-active turns off the .hcfoot hit layer)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-09 (fix/hs-hover-fade-gem). Before it, the travelling copy appeared under the cursor with its .hcfoot hit layer live, matched :hover, and hid its name / Health / power (it carries no hover face), leaving an empty banner.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hero-select/heroSelectPh.test.tsx'], lastVerifiedAt: '2026-11-09' },
  },
  {
    id: "R-ANCKIND-01",
    title: "Kindness × Ancient of Death: Great Presence also gets a Grave Invitation",
    statement:
      "With the Ancient of Death, every Great Presence (the start of turns 4, 8, 12, ...) also puts a Grave Invitation in hand, on the same Start-of-Turn beat as its Gift Discover. The queued Discover keeps its hand slot; a full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Death: \"Great Presence also gets you a Grave Invitation.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts greatPresenceGrantsCard / ancientAfterGreatPresence; reducer.ts (the greatPresence Start-of-Turn block)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCKIND-02",
    title: "Kindness × Ancient of Fortune: 2 Royal Allowances at the pick",
    statement:
      "With the Ancient of Fortune, the pick puts 2 Royal Allowances in hand, once (the reading Quillen x War's \"Get a Paragon.\" took). They may over-cap the hand, so a promised card is never lost. A later Great Presence adds none. ASSUMPTION for the owner: once at the pick, not on every Great Presence.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Fortune: \"Get 2 Royal Allowances.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickGetCard (count) / batch6OnPick" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCKIND-03",
    title: "Kindness × Ancient of War: Great Presence also gets a Champion's Regalia",
    statement:
      "With the Ancient of War, every Great Presence also puts a Champion's Regalia in hand, on the same Start-of-Turn beat. A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "War: \"Great Presence also gets you a Champion's Regalia.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts greatPresenceGrantsCard / ancientAfterGreatPresence" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCKIND-04",
    title: "Kindness × Ancient of Genesis: Great Presence lets you pick 2 Gifts",
    statement:
      "With the Ancient of Genesis, Great Presence's Discover lets you take 2 of the Gifts it offers: after the first pick the same offer comes back with the Gifts not taken, and the second pick closes it. No other Discover is reopened. The pending second pick survives a save.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Genesis: \"Great Presence lets you pick 2 Gifts.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts greatPresencePicks / ancientGreatPresenceSpec / ancientDiscoverPicksAgain / ancientReopenDiscover; reducer.ts (the discover case)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCKIND-05",
    title: "Kindness × Ancient of Time: End of Turn: 2 random Shop spells",
    statement:
      "With the Ancient of Time, End of Turn puts 2 random Shop spells (the run's pool, your Shop tier or lower: Pocket Magic's pool) in hand, on the Ancient of Time's own End-of-Turn beat. Great Presence is unchanged. A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Time: \"End of Turn: Get 2 random shop spells.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotRandomShopSpells / ancientRunBatchBEot (the ancientBatchBEot recurring entry)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCKIND-06",
    title: "Kindness × Ancient of Bonds: a Gift cast on a minion is also cast on a neighbour",
    statement:
      "With the Ancient of Bonds, a Gift (any card with the gift flag: the Great Presence Gifts; Tower Shield and Clue are Shop spells since R-HANDSPELL-SHOPBUFF-01, 2026-12-03) cast from hand on a board minion is also cast on ONE minion next to it: its only neighbour, or a seeded random one of two. The neighbour is chosen before the cast and takes each cast right after the target. It is the same cast: the spell count rises by one. A minion with no neighbour takes the Gift alone. Parting Gifts therefore sells the neighbour too.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Bonds: \"Gifts you cast on a minion also cast on an adjacent minion.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts giftsCastOnAdjacent / ancientGiftAdjacent; reducer.ts (the Gift play branch)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsKindness.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-01",
    title: "Merrin × Ancient of Death: Avenge (3) gets a random Shop spell",
    statement:
      "With the Ancient of Death, a hero Avenge (3) on ONE running count of friendly deaths across the Shop and combat gets a random Shop spell (your Shop tier or lower). Shop deaths pay right then; in combat the spell flies to hand the moment the death lands. Rune of Fury fires the combat half again. A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Death: \"Avenge (3): get a random Shop spell.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeRandomShopSpell / batchBShopDeath / batchBCombatMods (ancientGorrAvenge)" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-02",
    title: "Merrin × Ancient of Fortune: Pocket Magic is free, twice a turn",
    statement:
      "With the Ancient of Fortune, Pocket Magic costs 0 Gold and can be used twice each turn (the pairing's power override: cost 0, usesPerTurn 2). The button shows the uses left.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Fortune: \"Pocket Magic is free and can be used twice each turn.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.merrin.fortune (power override); StatusBar.tsx (the uses-left pill)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-03",
    title: "Merrin × Ancient of War: Pocket Magic's spells cast twice",
    statement:
      "With the Ancient of War, every spell Pocket Magic makes is stamped to cast twice when you cast it from hand (BoardCard.castMult, Hunch x Time's channel). It is a from-hand cast multiplier (R-MULT-06), so it multiplies with the others (Yazzus, Ancient Runes) and a single-cast spell still casts once. A spell from anywhere else is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "War: \"Spells you get from Pocket Magic cast again an additional time.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pocketMagicCastMult / ancientAfterPocketMagic; reducer.ts (the pocketMagic branch)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-04",
    title: "Merrin × Ancient of Genesis: Pocket Magic Discovers the spell",
    statement:
      "With the Ancient of Genesis, Pocket Magic opens a Discover of Shop spells (the spell Discover every card uses) instead of handing over a random one. It still costs 1 Gold, once per turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Genesis: \"Pocket Magic Discovers the spell instead.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pocketMagicDiscovers / ancientPocketMagicDiscovers; reducer.ts (the pocketMagic branch)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-05",
    title: "Merrin × Ancient of Time: Pocket Magic recharges after every 3 spells cast",
    statement:
      "With the Ancient of Time, every 3rd spell cast (one running count since the pick; every spell counts: a Shop spell, a Gift, a Ruby) recharges Pocket Magic right then, on top of its recharge each turn. Combat casts join the count at settle.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Time: \"Pocket Magic recharges after every 3 spells you cast.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spellsRechargePower / batchBSpellTick / batchBAfterCombat" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMERRIN-06",
    title: "Merrin × Ancient of Bonds: every spell cast gives one minion of each type +3/+4",
    statement:
      "With the Ancient of Bonds, every spell cast gives one friendly minion of each type +3/+4 (United Front's selection through the shared helper: an All-types minion always collects, a second minion of a type and a typeless minion do not). In the Shop it is permanent; in combat it is a combat buff on the living minions.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Bonds: \"Casting a spell gives a minion of each type +3/+4.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spellCastBuffsEachType / batchBOnSpellCast (bannerRecipientsOf); core simulate.ts (QuestCombatMods.ancientSpellBanners)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMerrin.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: 'R-HERO-UNITED-FRONT-01',
    title: 'Emissary: United Front counts Shop spells, never Rubies, and says so',
    statement: 'United Front gives a friendly minion of each type +1/+1 for every Shop spell cast this game. A Ruby does not count. Its text says "Shop spell" everywhere it is printed: the hero card, the live power text, and the Ancient of Time and Ancient of Bonds versions.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Discord, 2026-12-23, on the report that United Front says "spells" and a Ruby from hand does not count', quote: "yeah should say shop spells, i'll fix" },
      { kind: 'code', ref: 'packages/sim/src/heroes.ts vale; packages/sim/src/recruit.ts heroPowerText (unitedFront); packages/sim/src/ancients.ts vale' },
    ],
    currentBehaviour: 'Conforms since 2026-12-23 (text only). The count is `spellsCast`, which a Ruby never raises, except under Rune of the Spellstone. A Gift you cast does raise it (R-SHOPSPELL-01 says a Gift is not a Shop spell): left for the owner to rule on.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsEmissary.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: "R-ANCVALE-01",
    title: "Emissary × Ancient of Death: Avenge (4) triggers United Front",
    statement:
      "With the Ancient of Death, a hero Avenge (4) on ONE running count of friendly deaths across the Shop and combat triggers United Front. A Shop fire is a Shop buff, so it is permanent; a combat fire is a combat buff at the live spell count (this fight's casts included). Rune of Fury fires the combat half again.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Death: \"Avenge (4): Trigger United Front.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeUnitedFront / batchBShopDeath (fireShopUnitedFront); core simulate.ts (ancientFrontShape.avenge, fireUnitedFront)" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCVALE-02",
    title: "Emissary × Ancient of Fortune: the first Shop spell each turn is free",
    statement:
      "With the Ancient of Fortune, the first Shop spell you BUY each turn costs 0 Gold, from the spell slot or a spell offer in the minion row. A Ruby is not a Shop spell. The count is the run's own Shop spell buys this turn (kept on every run; Scrollz reads the same one, R-SCROLL-DRAKE-02), so a spell bought earlier that turn, before the pick, already used it.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Fortune: \"Your first Shop Spell each turn is free.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts firstShopSpellFree / ancientFirstSpellFree (through ancientEnchantedSpellCut) ; packages/sim/src/recruit.ts shopSpellsBoughtThisTurn / applySpellBought (RunState.shopSpellBuys)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCVALE-03",
    title: "Emissary × Ancient of War: United Front triggers twice",
    statement:
      "With the Ancient of War, United Front fires twice, each its own trigger and beat, at Start of Combat and wherever else it fires (a Shop replay).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "War: \"United Front triggers twice.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts unitedFrontReps / ancientUnitedFrontShape; core simulate.ts (ancientFrontShape.reps)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCVALE-05",
    title: "Emissary × Ancient of Time: United Front fires at End of Turn, permanently",
    statement:
      "With the Ancient of Time, United Front fires at End of Turn (the Ancient of Time's own beat) and no longer at Start of Combat. An End-of-Turn buff is a Shop buff, so its stats are PERMANENT and grow every turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Time: \"United Front triggers at End of Turn instead.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts unitedFrontAtEndOfTurn / ancientUnitedFrontAtEot / ancientRunBatchBEot; reducer.ts questCombatMods (unitedFront left out)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCVALE-06",
    title: "Emissary × Ancient of Bonds: United Front hits every friendly minion",
    statement:
      "With the Ancient of Bonds, United Front gives its +N/+N to every living friendly minion instead of one of each type.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Bonds: \"United Front hits all your minions.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts unitedFrontHitsAll / ancientUnitedFrontShape; core simulate.ts (ancientFrontShape.all)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCEMERALD-02",
    title: "Emerald Warden × Ancient of Fortune: minions of your Tier cost 2 Gold",
    statement:
      "With the Ancient of Fortune, a Shop minion of your current Shop tier costs at most 2 Gold (a price cap in offerBuyPrice: it never raises a lower price, and discounts still apply on top). It follows the tier as you upgrade.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Fortune: \"Minions of your tier cost 2g.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tierMinionsCost / ancientTierPrice; reducer.ts offerBuyPrice" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCEMERALD-03",
    title: "Emerald Warden × Ancient of War: at Tier 6 Vanguard casts Waking Rift for 1 Gold",
    statement:
      "With the Ancient of War, from Shop tier 6 Vanguard is ALSO a button: untargeted, 1 Gold, once per turn, casting Waking Rift (the real spell, through the Shop cast pipeline). Below tier 6 Vanguard stays passive: no button, no coin, and the text says which tier you are. A press with no minion on the board is refused and costs nothing. The tier-up minion is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "War: \"At tier 6, Vanguard can be activated for 1g to cast Waking Rift.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts vanguardActive / ancientSyncVanguard / ancientVanguardActivate; reducer.ts (the vanguard branch, the action boundary)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCEMERALD-08",
    title: "Emerald Warden × Ancient of War: hovering Vanguard previews Waking Rift",
    statement:
      "With the Ancient of War, hovering the Vanguard power shows the Waking Rift card beside it (the same side preview Hunch and Fibbsy use), at every Shop tier, so the player can read the spell the power names.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-22", quote: "this needs to show a waking rift tooltip on mouseover" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientVanguardSpellId; packages/ui/src/StatusBar.tsx previewCardId" },
    ],
    currentBehaviour: "Conforms (built 2026-11-22).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-22' },
  },
  {
    id: "R-ANCEMERALD-05",
    title: "Emerald Warden × Ancient of Time: End of Turn: a random minion of your Tier",
    statement:
      "With the Ancient of Time, End of Turn puts a random minion of exactly your Shop tier in hand, on the Ancient of Time's own End-of-Turn beat. A full hand gets none.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Time: \"Vanguard gains End of Turn: Get a random minion of your tier.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotTierMinion / ancientRunBatchBEot" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCEMERALD-06",
    title: "Emerald Warden × Ancient of Bonds: at Tier 6 Vanguard gets a minion of your top type for 1 Gold",
    statement:
      "With the Ancient of Bonds, from Shop tier 6 Vanguard is also a button: untargeted, 1 Gold, once per turn, getting a random minion of your most common board type (your Shop tier or lower; All-types cards count through the shared tribe helper). Below tier 6 it stays passive. No typed minion on the board, or a full hand, refuses the press.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-10 (Ancients batch B: Kindness, Merrin, Emissary, Emerald Warden)", quote: "Bonds: \"At tier 6, Vanguard can be activated for 1g to get a minion of your most common type.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts vanguardActive (topTribeMinion) / ancientVanguardActivate" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCDUOS-01",
    title: "Ancients in a Duos game: built behind a dev seam, off for players; what crosses to the teammate rides the pass",
    statement:
      "Priestess and Magician have all six Ancient pairings, and a Duos run can carry `ancients`, but ONLY through `createVersusRun`'s `dev.ancients` argument, which the UI passes on a DEV server or a bench bundle alone (`versusDevAncients`, a static build check, then a local storage key). No player build, room option, URL or setting turns Ancients on in Versus or Ranked Duos, and the seam is not on the wire: the room and the Worker never hear of it. A Duos run without `ancients` plays byte for byte as before. Everything a pairing gives the TEAMMATE travels on the passed card itself (`passBonds`, `passCopies`), so it lands exactly when and only when the card is received, once per pass key, through the room's existing pass rules (team only, one row per seq, refused when the teammate is away). Nothing new is asked of the Worker. A pass that comes back takes back what it gave the sender's card (Death's Rise, Genesis' copy). The combat halves ride the locked side's `questMods`, read per side.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "just build them so they work. we arent turning ancients on just yet, but build it out" },
      { kind: 'code', ref: "packages/sim/src/versus/run.ts createVersusRun (dev.ancients); packages/ui/src/versus/versusDevAncients.ts; packages/sim/src/duosPass.ts duosWireOf / receiveDuosPass / refundDuosPass; packages/sim/src/ancients.ts (the DUOS HEROES block)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts", "packages/sim/src/ancientsMagician.test.ts", "workers/versus/test/ancientsDuos.test.ts", "packages/ui/src/versus/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-01",
    title: "Priestess × Ancient of Death: a passed minion with an Echo gains Rise",
    statement:
      "With the Ancient of Death, every pass the Priestess makes (Passaria, an ordinary hand pass, a pass spell, a sold minion a rune passes) of a minion that has an Echo gives that minion Rise, permanently, on the card the teammate receives. A minion with no Echo, or one that already has Rise, is unchanged. A pass that comes back returns the minion without the Rise.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Death: Passing a minion with an Echo grants it Rise." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnPassMade; packages/sim/src/duosPass.ts refundDuosPass (ancRise)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts", "workers/versus/test/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-02",
    title: "Priestess × Ancient of Fortune: Passaria costs 0 Gold",
    statement:
      "With the Ancient of Fortune, Passaria costs 0 Gold (the pairing's hero-power shape). It is still once per turn.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Fortune: Passaria costs 0 Gold." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.priestess.fortune (power.cost)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-03",
    title: "Priestess × Ancient of War: Start of Combat, +2/+2 to your minions per card you passed this turn",
    statement:
      "With the Ancient of War, at Start of Combat every living friendly minion gains +2/+2 for each card the Priestess passed this turn, for that combat. Cards passed are the passes SHE made this turn of every kind (Passaria, the hand pass, a pass spell, a sold minion a rune passed); a pass that came back, a team effect and her teammate's passes do not count. The total is fixed when her side locks and is printed live on the power.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "War: Start of Combat: Give your minions +2/+2 for each card passed this turn." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientPassesThisTurn / duosCombatMods (ancientSocBuffAll)" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-03 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-04",
    title: "Priestess × Ancient of Genesis: Passaria costs 4 Gold and also gets you a plain copy",
    statement:
      "With the Ancient of Genesis, Passaria costs 4 Gold, and each Passaria pass also puts a plain copy of the passed minion (the printed card, never Gilded) in the Priestess' hand. A full hand gets no copy. Only Passaria does this, not other passes. A pass that comes back takes the copy out of her hand again while it is still there, with the 4 Gold and the charge returned.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Genesis: Passaria also gets you a plain copy of the minion you Pass but costs 4g." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnPassMade (copyUid); packages/sim/src/duosPass.ts refundDuosPass" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts", "packages/ui/src/versus/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-05",
    title: "Priestess × Ancient of Time: Passaria can be used twice each turn",
    statement:
      "With the Ancient of Time, Passaria has two uses each turn, each paid for. The power prints the uses left. A pass that comes back gives its use back, and a reload's replay of the turn's uses counts each one.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Time: Passaria can be used twice each turn." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ANCIENT_PAIRINGS.priestess.time (power.usesPerTurn); packages/sim/src/reducer.ts restoreEffectPass; packages/sim/src/duosPass.ts refundDuosPass" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-02 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCPRIESTESS-06",
    title: "Priestess × Ancient of Bonds: every pass gives both left-most minions +4/+4",
    statement:
      "With the Ancient of Bonds, every pass the Priestess makes gives her left-most board minion +4/+4 at once (the minion that is left-most after the passed card has left), permanently, and gives her teammate's left-most board minion +4/+4, permanently, the moment the passed card is received by their run. The teammate's half rides the pass (`passBonds`), so it is applied exactly once per pass key: a retry, a second pull or a reload never gives it twice, and it is never given without the card. A side with no board minion gets nothing. A pass the teammate's full hand refuses, or that the room refuses because the teammate is away, gives the teammate nothing; the Priestess keeps her own gain. The amount is the printed pairing at most, whatever a client sends.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Bonds: When you Pass, give your left-most minion and your teammate's left-most minion +4/+4." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnPassMade / ancientReceivePassBonds; packages/sim/src/reducer.ts receivePass" },
    ],
    currentBehaviour: "Superseded 2026-11-16 by R-ANCPASS3-04 (owner Ancient review): the pairing changed; see that rule.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsPriestess.test.ts", "workers/versus/test/ancientsDuos.test.ts", "packages/ui/src/versus/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-01",
    title: "Magician × Ancient of Death: a Magic Hat copy of a minion with an Echo gains Rise or Taunt",
    statement:
      "With the Ancient of Death, when Magic Hat sends a copy of a minion that has an Echo, the copy gains one of Rise or Taunt, a seeded coin flip off the run's own RNG. A keyword the copy already has is never the one given (with one of them it gains the other; with both, nothing). The Magician's own bought card is unchanged.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Death: Echo minions passed from Magic Hat gain Rise or Taunt at random." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnHatFired" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMagician.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-02",
    title: "Magician × Ancient of Fortune: each Magic Hat trigger takes 4 Gold off the Shop upgrade",
    statement:
      "With the Ancient of Fortune, each time Magic Hat triggers (a copy is sent), the Shop upgrade costs 4 Gold less, never below 0. It applies to the upgrade in front of you: tiering up sets the next price fresh, as for any upgrade discount. The power prints the current upgrade price.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Fortune: Triggering Magic Hat reduces your Shop upgrade cost by 4." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnHatTrigger (cutUpgradeCost); packages/sim/src/magicHat.ts magicHatBuy / restoreMagicHatSend" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMagician.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-03",
    title: "Magician × Ancient of War: Start of Combat, a minion both teammates have a copy of gains the other copy's stats",
    statement:
      "With the Ancient of War, at the opening Start of Combat of a tag-team fight, for every card that both the Magician's board and the teammate's board hold, the left-most copy on each board gains the other copy's Attack and Health (every stat read before any gain), for that combat. A Gilded copy pairs with a plain one. It happens once per fight whoever fights first: the copy on the board that fights first gains it as a combat buff, and the copy on the waiting board steps in that much bigger. A fight with no teammate board does nothing. The two sides are symmetric.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "War: Start of Combat: A minion that both you and your teammate control copies of gain each others stats." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts socRunLevel (ancientMateSwap); packages/sim/src/ancients.ts duosCombatMods" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/core/src/combat/ancientMateSwap.test.ts", "packages/sim/src/ancientsMagician.test.ts", "workers/versus/test/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-04",
    title: "Magician × Ancient of Genesis: 8 buys; a minion copy arrives Gilded, a spell arrives as 3 copies",
    statement:
      "With the Ancient of Genesis, Magic Hat activates after 8 Shop buys instead of 5. A minion copy is sent Gilded (the Magician keeps the card as bought). A spell copy arrives as 3 copies from one pass (`passCopies`): each lands in the teammate's hand while there is room, and the rest wait for room in order. The cap of 2 copies a turn still applies (one trigger is one copy, whatever it sends). The counter, the text and the ready glow all read 8.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Genesis: Magic Hat triggers after 8 buys, but Gilds the minion passed, or grants 3 copies of a spell passed." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientHatShape / ancientOnHatFired; packages/sim/src/magicHat.ts magicHatView; packages/sim/src/duosPass.ts receiveDuosPass (passCopies)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMagician.test.ts", "workers/versus/test/ancientsDuos.test.ts", "packages/ui/src/versus/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-05",
    title: "Magician × Ancient of Time: Start of Turn, a plain copy of a random card you have passed this game",
    statement:
      "With the Ancient of Time, at the start of each turn the Magician gets a plain copy of a random card the Magician has passed this game, on its own Start of Turn beat. The pool is every card the Magician sent: Magic Hat copies and the Magician's own passes, one entry per pass; a pass that came back is not in it. The pick is seeded off the run's RNG. Nothing passed yet, or a full hand: nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Time: Start of Turn: Get a random copy of a card you've passed this game." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts duosStartOfTurn / passedCardIds" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMagician.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-ANCMAGICIAN-06",
    title: "Magician × Ancient of Bonds: Magic Hat has no per-turn cap",
    statement:
      "With the Ancient of Bonds, Magic Hat may send any number of copies in a turn: a full hat is always active. The power says so, and the ready glow follows it.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-10 (Ancient pairings for the two Duos heroes)", quote: "Bonds: Magic Hat has no maximum triggers per turn." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientHatShape (noCap); packages/sim/src/magicHat.ts magicHatView / restoreMagicHatSend" },
    ],
    currentBehaviour: "Conforms (built 2026-11-10). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsMagician.test.ts", "packages/ui/src/versus/ancientsDuos.test.ts"], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: "R-DUOS-CINDY-01",
    title: "Cindy is Duos only; Golden Gratitude (0 Gold, once per game) gives her a Gilded copy of the teammate's next minion buy",
    statement:
      "Cindy is a `duosOnly` hero with 30 Health and 10 Armor, appended last to HEROES and out of every solo list and the "
      + "Mimic / Void / Power Shifter pools. Golden Gratitude costs 0 and is pressed once per GAME (`oncePerGame`). The press "
      + "ARMS it: her run reads `armed` and a `gratitude` team effect tells the teammate's run (`duos.gratitude`). With no "
      + "Duos state the press is refused and nothing is spent. The teammate's NEXT MINION BUY pays it once, from either "
      + "minion branch of the `buy` action (a normal offer, whatever put it in the Shop: a rune reward, a Discover into the "
      + "Shop, Contraband, a Golden Monkey; and a held Swap re-buy). A spell from the slot or the row, and a Starform, do not "
      + "count and do not spend it. Cindy gets a plain GILDED copy of the minion's card (`gildMinion` on its base def, no "
      + "buffs; a Gilded minion bought gives the same Gilded card), sent as an effect pass (`via: 'sale'`, `passGratitude`): "
      + "free, never refused for a full hand, dropped on a room refusal, and not a pass for any pass watcher on either run. "
      + "When it lands (or is held for room) her run reads `paid` and names the card. The teammate keeps the minion they "
      + "bought; the copy is taken before the triple check, so a triple-completing buy still pays. The power text reads the "
      + "live state (ready / waiting / spent) from `gratitudeView`. While armed the teammate's portrait of Cindy glows gold "
      + "(opacity / transform only) and her button wears a gold halo; her line plays on her screen as the arm is sent and on "
      + "the teammate's as it lands, once each. A reload replays her arm row (`restoreEffectPass` gratitude 'arm') and the "
      + "teammate's copy row ('pay'), so it never arms or pays twice.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14", quote: "Cindy, Duos only, 30 resolve, 10 Armor. Golden Gratitude: cost 0, once per game. The next minion your teammate buys gives you a Gilded copy of it." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14", quote: "While armed, the teammate's view shows a golden glow emanating from Cindy's portrait." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14", quote: "A voice line when she uses it, heard by Cindy AND the teammate." },
      { kind: 'code', ref: "packages/sim/src/goldenGratitude.ts armGratitude / gratitudeBuy / gratitudeLanded / restoreGratitudeArm / restoreGratitudePay; packages/sim/src/reducer.ts the heroPower gratitude branch, the buy branches, receivePass, restoreEffectPass; packages/sim/src/recruit.ts receiveTeamEffect; packages/ui/src/versus/duosPasses.ts replayRestore; packages/ui/src/versus/passLob.ts passFlightOf; packages/ui/src/versus/gratitudeVoice.ts; packages/ui/src/versus/DuosMateDock.tsx" },
    ],
    currentBehaviour: "Built 2026-11-14. Judgement calls for the owner: a Starform buy does not pay it (no minion leaves the Shop); the copy is the plain base card Gilded (no buffs).",
    example: "Ann, as Cindy, presses Golden Gratitude on turn 3. Her teammate Amy buys a spell (nothing happens), then a Tabbycat on turn 4: Amy keeps her Tabbycat and a Gilded Tabbycat lands in Ann's hand. Ann's power reads spent.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroCindy.test.ts", "packages/ui/src/versus/gratitude.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-01",
    title: "Cindy × Ancient of Death: Avenge (15), give your teammate a Goldcrafter",
    statement:
      "With the Ancient of Death, every 15th friendly death gives Cindy's TEAMMATE a Goldcrafter, and it repeats. It is ONE running count across every phase (`AncientsState.cindyDeaths`): a Shop death (every destroy path that walks `fireOnFriendDeath`: a destroy, a pending destroy, a devour) ticks it and pays the gift right then as a `gift` team effect; combat carries the count in (`QuestCombatMods.ancientMateGiftAvenge`) and each fire sends the gift to the teammate at once (`sendTeam`, a real-time `teamSend` on the death that paid it), and settle adds the fight's friendly deaths. A sale or a consume is not a death and never counts. Rune of Fury fires the combat half again, like every hero Avenge. The power prints the live count (N/15), ticking through a fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "Death: Avenge (15): give your teammate a Gildcrafter." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "counts ALL friendly deaths in EVERY phase ... Consumes do NOT count." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts cindyShopDeath / cindyCombatMods / cindyAfterCombat; packages/core/src/combat/simulate.ts the ancientMateGiftAvenge listener" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-19 by R-ANCIENT-CARRYOVER-01 (now \"When 15 friendly minions die\": the one running count across every phase is back, and Rune of Fury no longer repeats it); 2026-11-18 R-AVENGE-PER-COMBAT-01 no longer applies to it. Was: Conforms (built 2026-11-14). Dev-only: Ancients are off in every Duos game players can reach (R-ANCDUOS-01). \"Gildcrafter\" is the Goldcrafter spell.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCindy.test.ts", "packages/core/src/combat/cindyAncients.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-02",
    title: "Cindy × Ancient of Fortune: spending 40 Gold refreshes Golden Gratitude",
    statement:
      "With the Ancient of Fortune, every 40 Gold Cindy spends (one running count since the pick, `cindyGold`, read at the reducer's `spendGold`) gives Golden Gratitude its once-per-game use back: the spent charge is cleared and the power reads ready again, so it can be armed again. A refresh earned while the power is still WAITING on the teammate's buy is banked (`cindyRefreshBanked`) and pays the moment the Gilded copy lands. One earned while the power is still UNUSED is banked too (R-ANCSYS-05) and pays once the next use is spent. The power prints the Gold toward the next refresh (N/40) and a banked refresh.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "Fortune: Spending 40 Gold refreshes your hero power." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts cindyOnGoldSpent / refreshGratitude / ancientOnGratitudePaid; packages/sim/src/goldenGratitude.ts gratitudeLanded" },
    ],
    currentBehaviour: "Conforms (built 2026-11-14). Dev-only (R-ANCDUOS-01). A refresh earned while waiting OR while unused is banked (R-ANCSYS-05, 2026-11-16).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCindy.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-03",
    title: "Cindy × Ancient of War: Start of Combat, your left-most minion is Gilded (an Engraved one stays Gilded)",
    statement:
      "With the Ancient of War, at every Start of Combat Cindy's left-most living minion becomes Gilded for that fight: the Gilded flag (its effects double) and its printed stats again, a labelled combat buff (`QuestCombatMods.ancientSocGildLeftmost`, the Time gild's shape). An already Gilded minion is left alone. The gild is for the fight only, UNLESS that minion is Engraved: then the doubled stats come home through the Engraved rule and the minion keeps the Gilded status after the fight (`CombatCarryBacks.ancientGildKept`, applied at settle). Symmetric: either side carrying it gilds its own left-most.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "War: Start of Combat: your left-most minion is Gilded." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "fight only unless engraved, then it keeps the gilded status" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts socRunLevel (ancientSocGildLeftmost); packages/sim/src/ancients.ts cindyCombatMods / cindyAfterCombat; packages/sim/src/versus/mirror.ts carryAsPlayerFields" },
    ],
    currentBehaviour: "Conforms (built 2026-11-14). Dev-only (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/core/src/combat/cindyAncients.test.ts", "packages/sim/src/ancientsCindy.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-04",
    title: "Cindy × Ancient of Genesis: the minion the teammate bought is Gilded too",
    statement:
      "With the Ancient of Genesis, when Golden Gratitude pays out, the minion Cindy's teammate bought becomes Gilded as well (a Gild on the teammate's run, with its buff FX); Cindy still gets her Gilded copy, and a minion bought already Gilded stays as it is. The rule travels to the teammate's run as a rider on the arm (`gratitude` with `gild`). Picked AFTER the press, while the power waits, the rider follows as an `update` arm, which only adds riders to an arm the teammate's run already holds: it never arms a power that has paid or was never pressed.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "Genesis: Your teammate's copy is Gilded, too." },
      { kind: 'code', ref: "packages/sim/src/goldenGratitude.ts armGratitude / gratitudeMateArmed / gratitudeBuy; packages/sim/src/ancients.ts ancientGratitudeRiders / cindyOnPick" },
    ],
    currentBehaviour: "Conforms (built 2026-11-14). Dev-only (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCindy.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-05",
    title: "Cindy × Ancient of Time: you and your teammate get a Goldcrafter next turn",
    statement:
      "With the Ancient of Time, ONCE, at the Start of the turn after the pick, Cindy gets a Goldcrafter in hand (a full hand gets none) and her teammate gets one (a `gift` team effect: it waits for hand room on their run). It is its own Start-of-Turn beat. The power prints whether it is still to come or done.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "Time: You and your teammate get a Gildcrafter next turn." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts cindyOnPick / cindyStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-14). Dev-only (R-ANCDUOS-01).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCindy.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCCINDY-06",
    title: "Cindy × Ancient of Bonds: Golden Gratitude's two copies are Linked; a gain on one is gained by the other, with the same permanence",
    statement:
      "With the Ancient of Bonds, the minion the teammate bought and the Gilded copy Cindy gets are LINKED (`BoardCard.duosLink`, one id on both runs, riding the arm as `link` and the copy as itself), and both cards print \"Linked\" in the gold status tag, in the Shop and in combat. In the SHOP (either run, board, hand or a card waiting for room) a stat GAIN on one is measured at the reducer's action boundary (`duosLinkSync`) and sent to the twin's run as one `linkGain` per action, where the twin gains it permanently; the twin's baseline moves by that much, so a mirrored gain is never sent back (no ping-pong). In COMBAT the mirrored gain has the SAME permanence as the original: a combat-only gain reaches the twin only while the twin's board is the waiting tag-team reserve (added to its per-fight locked copy, combat-only, one hop), and a gain the body keeps (Engraved, a permanent combat gain) lands on the run card at settle and is sent to the twin's run then, permanently. Gilding either copy (a Gild, a triple, Genesis, War's kept gild) never breaks the link and is not a gain; a triple hands the link to its Golden. The link ENDS when either copy leaves its run (sold, destroyed, consumed, passed, swapped into the Shop): that run sends `linkEnd` and both cards drop it for good. A passed card never travels Linked. Ranked Duos works the same (both teammates are live runs); a served recorded team fights with the stats its runs had.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "Bonds: The copies of your cards are Linked. When one gains stats, the other does too." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-11-14 (Cindy's Ancient pairings)", quote: "if one player's minion is engraved, it would keep those stats as well" },
      { kind: 'code', ref: "packages/sim/src/duosLinks.ts; packages/sim/src/goldenGratitude.ts gratitudeBuy; packages/sim/src/reducer.ts settleAction / checkTriples / questCombatMods; packages/core/src/combat/simulate.ts ctx.buff (duosLinks) and the snapshot's `linked`; packages/ui/src/instView.ts / Unit.tsx LINKED_TAG" },
    ],
    currentBehaviour: "Conforms (built 2026-11-14). Dev-only (R-ANCDUOS-01). Known gap: a reload mid-turn drops that turn's actions on the reloading run, while a `linkGain` it already sent stays on the twin.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCindy.test.ts", "packages/core/src/combat/cindyAncients.test.ts", "packages/ui/src/cindyLinkedText.test.ts"], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: "R-ANCPASS1-01",
    title: "Auctioneer × Ancient of Bonds: End of Turn triggers your two left-most Shout minions",
    statement:
      "With the Ancient of Bonds, Pulse is unchanged, and End of Turn (its own beat, named after the picked Ancient) re-fires the Shouts of your two left-most Shout minions, left to right, through `replayBattlecry` (every Shout multiplier and tally hears each). One Shout minion fires once; none, nothing. It replaces the old \"Shouts buff the minions next to them +4/+3\".",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Proposal: \"End of Turn: trigger your two left-most Shouts.\" Owner picked: Use this" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotTriggerLeftmostShout (count) / ancientEotShoutCount; packages/sim/src/recruit.ts the ancientDrakkoEotShout entry" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCAUCT-06. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsAuctioneer.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-03",
    title: "Brackus × Ancient of Death: Avenge (3) gives every Tier 5 and Tier 6 minion +6/+6, in the warband, hand and Shop",
    statement:
      "With the Ancient of Death, a hero Avenge (3) on one running count of friendly deaths across the Shop and combat gives every Tier 5 and Tier 6 minion +6/+6, permanently: board, hand and Shop offers in the Shop; in combat the living Tier 5 / 6 bodies right then (carried home), and the hand and Shop at settle. Tier 7 minions no longer gain it.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Owner picked: \"Change: Tiers 5 and 6 instead of Tier 7\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeBuffTier7 (tiers) / brackusBuffTier7; packages/core/src/combat/simulate.ts ancientBrackusAvenge.tiers" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-16). Supersedes R-ANCBRACKUS-01. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBrackus.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-04",
    title: "Brackus × Ancient of War: Start of Combat summons a copy of your Tier 7 and also gives you a plain copy",
    statement:
      "With the Ancient of War, Start of Combat summons an exact copy of your left-most Tier 7 minion (as soon as there is room, as before) and also sends a plain copy of it to your hand right then (a live `toHand`; a full hand gets none).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Owner picked: \"Change: summon a copy, and get one too if you have room\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socCopyTier7 (toHand); packages/core/src/combat/simulate.ts ancientSummitCopy.toHand" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCBRACKUS-03. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBrackus.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-05",
    title: "Brackus × Ancient of Time: two turns after the pick, Start of Turn Discovers a Tier 7 minion, once",
    statement:
      "With the Ancient of Time, two turns after the pick (was three) the Start of Turn opens a Tier 7 Discover on its own beat, once. The power prints the countdown.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: fewer than 3 turns. Owner picked: Use the suggestion. Note: \"2 turns\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts discoverTier7InTurns / brackusStartOfTurn" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCBRACKUS-05. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBrackus.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-06",
    title: "Brackus × Ancient of Bonds: your Tier 7 minions are all types and gain \"Rally: give a minion of each type +10/+10 permanently\"",
    statement:
      "With the Ancient of Bonds, every Tier 7 minion on your board and in your hand is all types (the `allTribes` instance mark; combat seeds `universalTribe`) and carries the Rally keyword plus a grafted Rally (Paragon's `onRallyBuffOnePerTribe`, self-only, `fixed`): each time it attacks, one minion of each type gains +10/+10 PERMANENTLY (combat `permaGain`; the Tier 7 itself collects as all types). A Gilded Tier 7 still gives +10/+10. Stamped at every action boundary (`ancientSyncPass1`), never stacked. It replaces the old play-a-card per-tier buff.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Proposal: \"Your Tier 7 becomes all types and gains 'Rally: give a minion of each type +10/+10 permanently.'\" Owner picked: Use this" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts tier7AllTypesRally / ancientSyncPass1; packages/core/src/effects/arena.ts onRallyBuffOnePerTribe (fixed)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCBRACKUS-06. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBrackus.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-07",
    title: "Braum × Ancient of War: Start of Combat, your minions gain +8/+8 permanently for every Gilded minion played this game",
    statement:
      "With the Ancient of War, Start of Combat gives every friendly minion +8/+8 for every Gilded minion played this game (the count runs from the run start), and the grant is now PERMANENT: it rides home through `permaGain` (an Engraved body already keeps it), so it stacks fight after fight.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: make the buff permanent. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socBuffPerGildedPlayed (permanent); packages/core/src/combat/simulate.ts ancientSocBuffAll.permanent" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCBRAUM-03. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBraum.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-08",
    title: "Braum × Ancient of Bonds: Start of Combat, your Neutral minions triple their stats",
    statement:
      "With the Ancient of Bonds, Start of Combat gives every living friendly minion with no type (Neutral; an All-types minion is not Neutral) twice its current Attack and Health, so it fights at triple, a combat buff (Engraved keeps it). It replaces the old \"play a Gilded minion: +8/+8\".",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Two ideas from Mike. Owner picked: \"A: Start of Combat, triple your Neutral minions' stats\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts socTripleNeutrals; packages/core/src/combat/simulate.ts ancientTripleNeutrals" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCBRAUM-06. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsBraum.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-09",
    title: "Cassen × Ancient of Time: two commissions can be working at once",
    statement:
      "With the Ancient of Time, Commission can be used twice each turn and a second commission can run beside the first (`AncientsState.cassenSecond`), with the normal delays (it no longer makes every commission due next turn). Each pays on its own Start-of-Turn beat; when the first pays and the second is still working, the second moves into the first slot. A third is refused. The power prints both running commissions, or the open slot and the options.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Proposal: \"Choose two commissions to be live at once.\" Owner picked: Use this" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts twoCommissions / ancientCommissionSecond / ancientTakeDueSecondCommission; packages/sim/src/reducer.ts commission branch + turn open; packages/ui/src/StatusBar.tsx" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCCASSEN-05. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsCassen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-10",
    title: "Darah × Ancient of War: a hero Pummel (200) banks a charge of Swap, up to twice per combat",
    statement:
      "With the Ancient of War, the hero-level Pummel on the lifetime landed-hit tally pays a Swap charge at each multiple of 200 crossed, at most twice per fight (was 140, once). Each payout is a live flagged `questTrigger`, banked at settle.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: Pummel 200 and twice, instead of 140 and once. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pummelSwapCharge (perCombat); packages/core/src/combat/simulate.ts noteAncientPummel ancientPummelChargePaid" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDARAH-03. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDarah.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCDARAH-08",
    title: "Darah × Ancient of Time: Start of Turn and End of Turn cast Lasso",
    statement:
      "With the Ancient of Time, Lasso is cast twice a turn through the real Shop cast pipeline, from the hero power: at Start of Turn (when the recruit phase opens, its own Start-of-Turn beat with the Ancient proc burst) and at End of Turn (its own beat). Each steals a random minion from the Shop into your hand; an empty Shop or a full hand: nothing (Lasso's own rule).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Claude Code session, 2026-11-19 (Darah Ancients)", quote: "Start of Turn and End of Turn: cast Lasso." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts sotCastSpell / darahStartOfTurn / eotCastSpell / ancientRunDarahEotCopy; packages/sim/src/recruit.ts the ancientDarahEotCopy entry" },
    ],
    currentBehaviour: "Conforms (built 2026-11-19). Supersedes R-ANCPASS1-11.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDarah.test.ts", "packages/sim/src/ancientProcCases.g2.testkit.ts"], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: "R-ANCPASS1-12",
    title: "Disco Dan × Ancient of War: your Setlist cards gain +20/+20",
    statement:
      "With the Ancient of War, the moment it awakens, the Setlist cards you hold (board and hand) gain +20/+20, permanently, once. It replaces Ward and Flurry.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike voted Change, Kevin voted Neutral. Owner picked: \"Change: Setlist cards gain +20/+20\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickSetlistStats / batch6OnPick" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDISCO-03. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-13",
    title: "Disco Dan × Ancient of Genesis: Discover a Tier 7 minion that unlocks the turn after you reach Shop tier 6",
    statement:
      "With the Ancient of Genesis, the moment it awakens you Discover a Tier 7 minion. Below Shop tier 6 it is locked until Tier 6, and reaching Tier 6 turns that into a lock until the NEXT turn (`ancientSyncPass1` at the action boundary), so it is playable the turn after you reach Tier 6. Picked at Tier 6 already: no lock.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Kevin: it unlocks the turn after you reach Tier 6. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickDiscoverTier7Locked (nextTurn) / ancientOnDiscoverTaken / ancientSyncPass1" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDISCO-04. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDiscoDan.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-14",
    title: "Drakko × Ancient of Death: your Drakkos are all types",
    statement:
      "With the Ancient of Death, every Drakko on your board and in your hand is all types (the `allTribes` instance mark, stamped at every action boundary; combat seeds `universalTribe`). It replaces the old Undead / Beast retype.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike asked: should Drakkos become all types instead? Owner picked: All types" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts drakkoAllTypes / ancientSyncPass1" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDRAKKO-01. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-15",
    title: "Drakko × Ancient of Time: End of Turn and Start of Combat trigger your left-most Shout minion",
    statement:
      "With the Ancient of Time, End of Turn re-fires the left-most Shout minion (Echoing Roar's rule), and now Start of Combat does too: the left-most living Shout minion fires through the shared combat Shout path (`ancientEdgeShouts` with `leftOnly`), before the first attack.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: also trigger at Start of Combat. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotTriggerLeftmostShout (alsoSoc); packages/core/src/combat/simulate.ts ancientEdgeShouts.leftOnly" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDRAKKO-05. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-16",
    title: "Drakko × Ancient of Bonds: each Shout gives your Drakkos everywhere +X/+X; X starts at +1/+1 and improves +1/+1 every 3 Shouts",
    statement:
      "With the Ancient of Bonds, every Shout fire (a Drakko repeat is its own fire) gives your Drakkos on the board, in hand and in the Shop the live +X/+X, permanently, then counts it; every 3rd fire improves X by +1/+1 (one running count across phases). In combat the living Drakko bodies gain it right then (carried home) and settle pays the hand and Shop the same sequence from the fight's Shout fires. The power prints X and the Shouts to the next improve.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: \"and improve this\", starting at +1/+1. Owner note: \"they should buff drakkos in hand/shop as well, and add an 'improve this ever 3 shouts triggered.' start the buff at +1/+1 and it improves +1/+1.\"" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts shoutBuffsDrakkos (improveEvery) / drakkoBondsTick; packages/core/src/combat/simulate.ts ancientShoutBuffsCard" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCDRAKKO-06. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsDrakko.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-17",
    title: "Emerald Warden × Ancient of Death: Avenge (6) gets a random minion of your Tier, once per turn",
    statement:
      "With the Ancient of Death, the hero Avenge (6) on one running count across the Shop and combat gets a random minion of your Shop tier, at most once per turn (the Shop and its combat): a later fire that turn pays nothing (the count still moves). A combat payout pulses a flagged `questTrigger` that settle reads to spend the turn. The power prints \"Used this turn.\"",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: once per turn. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts avengeTierMinion (oncePerTurn) / batchBShopDeath / ewAvengeWave; packages/core/src/combat/simulate.ts ancientGorrAvenge.limit" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (built 2026-11-16). Supersedes R-ANCEMERALD-01. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-18",
    title: "Emerald Warden × Ancient of Genesis: at Tier 6 Vanguard Discovers a Tier 7 minion for 5 Gold",
    statement:
      "With the Ancient of Genesis, from Shop tier 6 Vanguard is also a button: 5 Gold (was 4), once per turn, opens a Tier 7 Discover.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Kevin: 5 Gold instead of 4. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts vanguardActive (discoverTier7, cost 5)" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCEMERALD-04. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmeraldWarden.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCPASS1-19",
    title: "Emissary × Ancient of Genesis: every 5 spells cast gets a random Shop spell of Tier 3 or higher",
    statement:
      "With the Ancient of Genesis, every 5th spell cast (one running count since the pick, Shop and combat) gets a random Shop spell of Tier 3 or higher, up to your Shop tier; below Tier 3 it is a Tier 3 spell, so the grant is never empty. Combat pays it mid-fight from the same pool (`ancientSpellCountGrant.ids`).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairing review, owner picks via the lead, 2026-11-16 (part 1)", quote: "Mike: the spell comes from Tier 3 or higher. Owner picked: Use the suggestion" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts spellsGrantShopSpell (minTier) / vgSpellPool; packages/core/src/combat/simulate.ts ancientSpellCountGrant.ids" },
    ],
    currentBehaviour: "Conforms (built 2026-11-16). Supersedes R-ANCVALE-04. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsEmissary.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-03",
    title: "Ancients: the pick looks back at what already happened this turn",
    statement:
      "One shared look-back at the pick: a pairing accounts for what already happened this turn or cycle. The reducer stamps the turn the slot-0 power was used (`AncientsState.powerUsedWave`); `pickTurnPowerUse` applies it: a `usesPerTurn` reshape (Nadja / Merrin × Fortune, Cassen × Time) counts it as this turn's first use, Xerox × Genesis marks its one use this turn, Rascal × Bonds gives that turn's discount. Counts already past a lowered need are clamped one short so the next action pays and the glow lights (Ayse × Bonds, Juggler × Genesis). Frank × Time counts the minions already bought this turn among its first 3; Hunch × Bonds counts targeted spells already cast this turn (counted on every Ancients run). Quillen × Genesis picked with 2 types already archived opens its Discover at the pick (`payArchiveIfFull`, the reducer's pick case).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16 (findings 1-3), fix list from the lead", quote: "Owner via the lead, 2026-11-16: a RETROACTIVE LOOK-BACK rule: when an Ancient is picked, it accounts for what already happened this turn/cycle. One shared rule at the pick: Xerox Genesis, Nadja Fortune, Rascal Bonds, Ayse Bonds, Quillen Genesis, and the same class elsewhere." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickAncient / pickTurnPowerUse / ancientNotePowerUse; packages/sim/src/reducer.ts heroPower" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). NARROWED 2026-11-20 by R-ANCFIX-11: a one-shot \"first X each turn\" bonus (Gorr x Genesis / Fortune and the same class) counts from the pick, so it pays on the next X. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsXerox.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-04",
    title: "Hunch × Ancient of Bonds: Rubies, Clues and aimed Gifts are targeted spells too",
    statement:
      "The first 3 targeted spells each turn cast twice: a Ruby (`rubyCastCount`) an aimed Whisper (`giftCastCount`) and an aimed Clue or Tower Shield (Shop spells, `spellCasts`) are targeted spells, as for Yazzus, so they cast twice and each spends one of the 3 (`ancientNoteTargetedCast` at those cast sites).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16 (findings 1-3), fix list from the lead", quote: "Owner via the lead, 2026-11-16: Hunch x Bonds: confirmed, ALL spells count (Rubies, Clues, Gifts, etc.)." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientTargetedCastMult / ancientNoteTargetedCast; packages/sim/src/recruit.ts rubyCastCount / giftCastCount; packages/sim/src/reducer.ts the Ruby / Gift / Whisper cast sites" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsHunch.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-05",
    title: "Indy × Ancient of Time: an Engraved right-most minion keeps the Gild after combat",
    statement:
      "The Start of Combat gild on the right-most minion follows the Cindy × War Engraved ruling: an Engraved body keeps the doubled stats (the Engraved rule) and its run uid rides `ancientGildKept`, so settle keeps it Gilded (and it counts as a gild).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16 (findings 1-3), fix list from the lead", quote: "Owner via the lead, 2026-11-16: Indy x Time: confirmed, an Engraved right-most minion stays Gilded." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientTimeGild (gildKeptLog); packages/sim/src/ancients.ts ancientAfterCombat (socGildRightmost)" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancients.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-07",
    title: "A pairing that lowers a count: a count already at or past the new need is clamped one short",
    statement:
      "When an Ancient is picked that lowers how many of something a power or minion needs, a count already at or past the new need is clamped to need - 1, so a counter never sits full and unpaid: the next one pays and any armed glow lights. Today: Juggler × Genesis (a Coin every 2 buys) and Pete × Genesis (an Indy every 4 Refreshes).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16 (findings 1-3), fix list from the lead", quote: "clamp the count at the pick so 2/2 pays on the right buy and the armed glow lights" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickAncient (Juggler), batch6OnPick (`indyEvery`)" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). Ayse × Bonds, its first case, left on 2026-12-30: Lucky Seat itself needs 2 now. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsJuggler.test.ts", "packages/sim/src/ancientsPete.test.ts"], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: "R-ANCFIX-08",
    title: "Ancient power texts print the real current value",
    statement:
      "Ancient power texts print the real current value and use the game's terms. End-of-Turn payouts fold the End-of-Turn repeats (Chronos, Chrono Staff, Parliament) into their numbers (Xerox × Fortune, Ayse × Time, Flint × Time); every other End-of-Turn pairing adds \"It triggers N times this turn.\" when it repeats. Counts read in the right number (\"1 time\", \"Uses left: 1\"), Mimic × Fortune names Gold, Drakko × Genesis says Drumline is done once its completions are used, Brackus × War's offer names the left-most Tier 7 minion, and texts say \"Shop tier\" (never Tavern Tier or a bare \"your Tier\") and \"Refresh\".",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16 (findings 1-3), fix list from the lead", quote: "Owner via the lead, 2026-11-16: Fix all text inconsistencies; Xerox Fortune End of Turn multiplier text, look at it widespread." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientPowerText / batch5PowerText / the pairing texts; packages/sim/src/recruit.ts CIA_SUIT_TEXT / COMMISSION_TEXT" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsXerox.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-09",
    title: "Ancients: every per-combat or per-turn cap shows a counter, live in combat",
    statement:
      "Any Ancient pairing with a max count per combat or per phase prints how many are left. Rayse × War / Genesis and Lord of the Risen × Death / Genesis print \"(N left this combat)\": the simulator pulses `ANCIENT_CAP_SPENT_FLAG` each time the budget is spent, and the replay's tally (`combatQuestDelta.capSpent` -> `AncientPowerLive.capSpent`) counts it down live. The capped Pummels (Albus, Gorr, Darah, Gildmaster × War) print their payouts left from the crossings the fight on screen has made, as Flash × War does.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16, owner rulings via the lead", quote: "Owner via the lead, 2026-11-16: anything with a max count per combat or per phase must SHOW a counter. Lord of the Risen x Genesis shows its count on the hero power. Live in combat too where the pattern allows." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ANCIENT_CAP_SPENT_FLAG; packages/sim/src/ancients.ts capLeftText; packages/ui/src/useCombatReplay.ts capSpent; packages/ui/src/StatusBar.tsx" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsRisen.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-10",
    title: "Hunch × Ancient of Death: the Avenge (4) counts Shop deaths too",
    statement:
      "One running Avenge (4) count across the Shop and combat (`AncientsState.hunchDeaths`, carried into the fight as `ancientAvengeSpells.tick`, banked at settle), like every other hero Avenge. A Shop death ticks it (`ancientHunchShopDeath`) and every 4th improves your spells +1/+1 right then (Mastery's improve reps). The power prints the running count in both phases. Supersedes R-ANCHUNCH-01.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Ancient pairings audit 2026-11-16, owner rulings via the lead", quote: "Owner via the lead, 2026-11-16: Hunch x Death's Avenge (4) counts Shop deaths too, one running count across Shop and combat like every other hero Avenge." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientHunchShopDeath / hunchLive / ancientSpellbookAvengeLeft; packages/core/src/combat/simulate.ts ancientAvengeSpells.tick" },
    ],
    currentBehaviour: "PARTLY SUPERSEDED 2026-11-18 by R-AVENGE-PER-COMBAT-01 (an Avenge count is per phase: nothing carries from the Shop into a fight or from one fight to the next). Was: Conforms (fixed 2026-11-16). Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsHunch.test.ts"], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCFIX-11",
    title: "Ancients: a one-shot \"first X each turn\" bonus gained mid-turn pays on the NEXT X, never \"Used this turn\"",
    statement:
      "When a pairing is gained mid-turn (the pick, or a power gained later through `ancientSyncPower`), a ONE-SHOT \"the first X you buy each turn\" bonus counts from that moment: `syncPower` stamps the turn's counts (`AncientsState.pairedAt`: minions bought, Dwarves bought, Memory minions bought, Shop spells bought) and the bonus reads its count since then on that turn (`sincePairing`). So the next qualifying buy after the pick is \"the first\", and the power text says \"Ready this turn.\" until it pays. Covered: Gorr x Genesis (a plain copy of the first minion), Gorr x Fortune (the first minion is free), Gambler x Time (the first minion is cheaper while Dice is locked), Flint x Fortune (the first Dwarf is free), Membrance x Genesis (a copy of the first Memory minion), Emissary x Fortune (the first Shop spell is free). The next turn counts from its start as normal. The shared one-freebie-per-turn marker still applies to the free buys. Not covered (they keep R-ANCFIX-03's look-back): counts (Flint x Time's Dwarves bought this turn) and the multi-use \"first N\" limits (Frank x Time, Juggler x Time, Hunch x Bonds). Gorr's own Four Peat keeps its 3-buy count from the turn's start: it is the hero's power, not the Ancient's. Narrows R-ANCFIX-03 for the one-shot bonuses.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner report 2026-11-20 (Gorr x Genesis taken mid-round showed \"Used this turn\")", quote: "getting this ancient should start/trigger on the next buy if this happens mid round, and not already be spent." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts syncPower (pairedAt) / sincePairing / gorrFirstOpen / ancientGorrFirstFree / ancientLockedFirstDiscount / ancientTribeFirstFree / ancientFirstSpellFree / batchCOnBuy" },
    ],
    currentBehaviour: "Conforms (fixed 2026-11-20). Before, the turn's counts ran from the turn's start whatever was picked, so a pairing picked after a buy was already spent. Dev-only (Scene Builder, Set 3, the Ancients flag).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/ancientsGorr.test.ts"], lastVerifiedAt: '2026-11-20' },
  },
  {
    id: "R-ANCSYS-01",
    title: 'Ancients: a hero power gained after the pick gets its pairing in full (shape and starting stamps)',
    statement:
      "The picked Ancient's pairing follows the power in slot 0 (R-HERO-POWER-REPLACED-02), and so does everything the pick stamps for it. When slot 0 changes after the pick (Power Shifter, Void's turn-4 picks), `ancientSyncPower` re-stamps the power shape (`powerOverride`: cost, uses each turn, passive, untargeted, once per game, whole-game uses) for the new power, and runs that pairing's starting stamps (Xerox x Genesis' extra charge, the printed start gain of Soren x War / Gorr x Bonds / Ayse x War / Underdweller x Bonds, Midas x Fortune's Pouch value, Brackus x Time's countdown, and the pairing's pick-time grants) once per power per run (`AncientsState.pairedFor`), so swapping away and back never pays them twice. It runs from `pickAncient`, from `pickPower`, and at the reducer's every-action boundary; it is a no-op while the stamped power is still held. Mimic's pairing is Mimicry's own and never re-syncs.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ancients system audit fix brief via the lead, 2026-11-16 (F1)', quote: "Power gained after the Ancient pick ... shows the new pairing's text but not its power changes." },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientSyncPower / syncPower / pairingStamps; packages/sim/src/reducer.ts pickPower + the every-action boundary' },
    ],
    currentBehaviour: "Conforms from 2026-11-16. Before, the stamps ran once at the pick for the power held then, so e.g. Merrin x Fortune after a Power Shift still cost 1 Gold and refused its second use. Judgement call: the pick-time one-shot grants (Kindness x Fortune's card, Disco Dan's Discovers) also land for a power gained later, so their 'when this awakened' text stays true.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSystem.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCSYS-03",
    title: 'Ancients: every effect whose text says Refresh counts as a Refresh (meter and Refresh pairings)',
    statement:
      "A Shop re-roll made by an effect whose text says Refresh (Grand Larceny, Sigil of Kinship, Spell Cart, Membrance's power, Gorr x Time's End of Turn refresh) is a Refresh like a pressed one: it fills the Ancient meter by its `refresh` value and runs the Refresh pairings (Tradesman x Bonds' upgrade discount, Tradesman x Genesis' count toward Lasso) through `ancientOnEffectRefresh`, after the new row is in. Refreshes that already go through the reducer's `refreshTavern` (the button, free refreshes, Clearance, Buyout) count exactly once, as before. The turn-start roll is not a Refresh.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ancients system audit fix brief via the lead, 2026-11-16 (F6)', quote: 'Owner rule: the text says "Refresh", so they count.' },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientOnEffectRefresh; packages/sim/src/recruit.ts giftGrandLarceny / spellRefreshToTribe / spellRefreshToSpells; packages/sim/src/reducer.ts Membrance's power" },
    ],
    currentBehaviour: 'Conforms from 2026-11-16. Before, these five re-rolled the Shop directly and skipped the meter and the Tradesman hooks.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSystem.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCSYS-04",
    title: 'Ancients: Drakko x Bonds, Emerald Warden x Death and Gorun x Death count live through a fight',
    statement:
      "Real time (R-REALTIME-01): during a replayed fight the hero power text folds in what the fight has done so far. Drakko x Bonds' +X/+X and 'more to go' move with each friendly Shout fire, Emerald Warden x Death shows 'Used this turn.' the moment its once-per-turn Avenge pays, and Gorun x Death's 'left this turn' counts down with each Attack gift. Each pulses a side-tagged `questTrigger` (`ANCIENT_DRAKKO_SHOUT_FLAG`, `ANCIENT_EW_AVENGE_FLAG`, `ANCIENT_GORUN_GIFT_FLAG`) that the replay tally counts up to the beat on screen (`AncientPowerLive.shoutFires` / `ewAvengeFired` / `attackGifts`). Drakko x Bonds' hand and Shop Drakkos still gain at settle: the fight is a pure function of the two boards and never writes run state.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ancients system audit fix brief via the lead, 2026-11-16 (F7)', quote: 'Live mid-combat counters (owner real-time rule)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts the Drakko Bonds listener + the ancientDeathGivesAttack give; packages/sim/src/ancients.ts batch5PowerText / ewAvengeUsedText / pass2PowerText; packages/ui/src/useCombatReplay.ts questDelta' },
    ],
    currentBehaviour: 'Conforms from 2026-11-16. Before, all three read only the settled run fields, so they froze for the whole fight.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSystem.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: "R-ANCSYS-05",
    title: 'Cindy x Ancient of Fortune: a refresh earned while Golden Gratitude is unused is banked, never lost',
    statement:
      "Every 40 Gold spent refreshes Golden Gratitude. A refresh earned while the power is still unused is banked (`cindyRefreshBanked`), printed on the power ('A refresh is banked for after your next use.'), and pays once the next use is spent (the Gilded copy lands), exactly like one earned while the power waits on the teammate's buy.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ancients system audit fix brief via the lead, 2026-11-16 (F8)', quote: 'Bank it and apply it when the power is next spent (`cindyRefreshBanked`), and make the text show the banked refresh.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts refreshGratitude / ancientOnGratitudePaid / cindyPowerText' },
    ],
    currentBehaviour: 'Conforms from 2026-11-16. Dev-only (R-ANCDUOS-01). Before, a refresh earned while unused was dropped.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsCindy.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-ANCIENTS-UNPAIRED-ARCHIVED-01',
    title: 'While the Ancients switch is on, a hero with no Ancient pairings is archived: offered nowhere, until its pairings are written',
    statement:
      'With `ANCIENTS_LIVE` on, `isArchivedHero` reads true for any hero without all six pairings in `ANCIENT_PAIRINGS` '
      + '(`heroArchivedByAncients`, installed into heroes.ts by ancientsRelease.ts). It then follows R-HERO-01 exactly: never '
      + 'offered at hero select in any mode (Play / Ranked, Practice, Gauntlet, Versus 1v1 / Group / Duos / Ranked Duos), never '
      + 'a generated or bot seat, never a synthesized pool board, never a Mimic / Void / Power Shifter Discover, hidden from the '
      + 'Compendium; the Scene Builder lists it as archived and can still start a run on it. Recorded seats of it are still '
      + 'served and every stored reference resolves. The gate holds in EVERY bundle, including the Versus Worker, which deals '
      + 'heroes through the lean `@game/sim/versus/server` entry and never loads ancientsRelease.ts: heroes.ts starts with the '
      + 'lean mirror (`ancientsSwitch.ts` HEROES_WITHOUT_ANCIENTS), pinned to ANCIENT_PAIRINGS by test, so writing all six '
      + 'pairings and removing the id makes it offerable again. With the switch off nothing changes.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (unpaired heroes while Ancients are live)', quote: 'when ancients go live, any hero that does not have ancients CANNOT be offered' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06 (Runesmith dealt in Duos)', quote: 'make sure duos has the same hero flags (other than including duos minions) as ranked. He doesn\'t have ancients and therefore should be disabled.' },
      { kind: 'code', ref: 'packages/sim/src/ancientsRelease.ts heroArchivedByAncients / withAncientsLive; packages/sim/src/heroes.ts setHeroReleaseArchiveGate / isArchivedHero; packages/sim/src/ancientsSwitch.ts HEROES_WITHOUT_ANCIENTS / heroArchivedByAncientsLean; packages/sim/src/synthesize.ts synthHeroes; packages/ui/src/MinionBook.tsx heroesToShow' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17 on the client. Fixed 2026-12-06 for the Versus Worker: the gate was installed only where ancientsRelease.ts loaded, so the Worker dealt Runesmith and Guardian in Versus and Ranked Duos. Runesmith and Guardian got their six pairings on 2026-12-29, so no hero is held back by this gate alone today.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnpairedArchive.test.ts', 'packages/sim/src/ancientsSwitch.test.ts', 'packages/sim/src/versus/heroOffersAncientsGate.test.ts'], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: 'R-ANCFORT-SOREN-01',
    title: 'Soren × Ancient of Fortune: Reclaim becomes "Target a friendly minion to destroy it and gain 1 Gold"',
    statement:
      'With the Ancient of Fortune, Reclaim targets a friendly board minion, destroys it right away in the Shop phase and '
      + 'gains 1 Gold. No copy is resummoned and nothing is marked for Start of Combat. The destroy is the shared Shop destroy '
      + '(destroyMinionInShop with default options), exactly as every other Recruit-phase destroy: a real death, so its Echo '
      + 'fires and death watchers hear it, and a Rise, Rebirth or Open Grave brings it back. Still free and once per turn; '
      + 'no target, or a minion not on the board, does nothing and spends nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (Fortune tweaks)', quote: 'SOREN x FORTUNE: Reclaim becomes: "Target a friendly minion to destroy it and gain 4 Gold."' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-18 (Fortune tweaks, follow-up)', quote: 'Soren x Fortune Reclaim gives 1 Gold instead of 4. Text: "Target a friendly minion to destroy it and gain 1 Gold."' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts reclaimInShop / ancientShopReclaim; packages/sim/src/reducer.ts resummon branch' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17 (supersedes R-ANCSOREN-02).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSoren.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-ANCFORT-GORUN-01',
    title: 'Gorun × Ancient of Fortune: every 4 attacks, 1 Gold next turn',
    statement:
      'With the Ancient of Fortune, friendly attacks fill one running count that carries across fights. Every 4th attack '
      + 'banks 1 Gold for next turn, pulsed live. The power text prints the attacks still needed, live through a fight.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (Fortune tweaks)', quote: 'GORUN x FORTUNE: change "every 5 attacks" to "every 4 attacks"' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts attacksGold (every: 4); packages/core/src/combat/simulate.ts ancientAttackGold' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17 (supersedes R-ANCGORUN-02).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsGorun.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-ANCFORT-AUCT-01',
    title: 'Auctioneer × Ancient of Fortune: every 2 Shouts triggered in the Shop phase bank 1 Gold for next turn',
    statement:
      'Every Shout FIRE in the Shop phase (played from hand, Pulse, any replay, End-of-Turn replays) advances one running '
      + 'count (AncientsState.shoutTick) that carries across turns. Every 2nd fire banks 1 Gold for next turn the moment it '
      + 'fires and plays the Ancient proc; the other fires bank nothing. Shouts fired in combat do not count. The power text '
      + 'prints the Shouts still needed for the next Gold ("(N more to go)") and the Gold banked so far this turn.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (Fortune tweaks)', quote: 'AUCTIONEER x FORTUNE: change to every 2 Shouts gives 1 Gold next turn, with a live countdown' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts shopShoutGold (every: 2) / ancientOnShopShout / {shoutLeft}' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17 (supersedes R-ANCAUCT-02).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAuctioneer.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-ANCWAR-MIDAS-01',
    title: 'Midas × Ancient of War: Start of Combat, a friendly minion gains Ward for every Gilded minion you control',
    statement:
      'With the Ancient of War, at Start of Combat, count the living Gilded minions on that side\'s OWN board (the board only, '
      + 'never the hand; enemy Gilded minions do not count). That many friendly minions gain Ward for that combat: each a '
      + 'DISTINCT random living friendly minion that does not already have Ward, drawn from the side\'s seeded grant stream. '
      + 'More Gilded minions than minions without Ward: the rest fizzle. No Gilded minion on the board: nothing. One Start of '
      + 'Combat beat and one Ancient proc for the whole grant. It works identically for a recorded or enemy Midas (it reads its '
      + 'own side), and a board recorded under the old rule fights by this one. Supersedes R-ANCPASS2-19.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin via the lead, 2026-11-18', quote: 'Start of Combat: give a friendly minion Ward for every Gilded minion you control.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts socWardPerGilded / pass2CombatMods; packages/core/src/combat/simulate.ts the Start-of-Combat ancientMidasWard block' },
    ],
    currentBehaviour: 'Conforms from 2026-11-18 (supersedes R-ANCPASS2-19).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsMidas.test.ts'], lastVerifiedAt: '2026-11-18' },
  },
  {
    id: 'R-ANCIENT-CARRYOVER-01',
    title: 'Gildmaster × Death and Cindy × Death read "When N friendly minions die" and carry over, like Braum × Death',
    statement:
      'With the Ancient of Death, Gildmaster reads "When 17 friendly minions die, get a Goldcrafter." and Cindy reads "When '
      + '15 friendly minions die, give your teammate a Goldcrafter." (was Avenge (17) / Avenge (15)). Neither is an Avenge: '
      + 'each is ONE running count of friendly deaths across the Shop and every fight, the Braum × Death counter (Rune of '
      + 'Body Counting\'s shape). A Shop death ticks it (and the Nth pays right then); the count goes into the fight as the '
      + 'carried tick and pays mid-fight on the death that completes it (a live toHand for Gildmaster, a real-time teamSend '
      + 'for Cindy); settle adds the fight\'s friendly deaths, and the phase reset (`ancientAvengeReset`) keeps it. It '
      + 'repeats every N on that running count. Being "when N die" and not an Avenge, Rune of Fury does not repeat it '
      + '(Braum × Death\'s rule). Both sides fight by the same rule (a snapshot carries its tick and the `carry` flag). '
      + 'The power prints the live countdown "(N more to go)", ticking with each death through a fight. Every other Ancient '
      + 'of Death hero Avenge stays per combat (R-AVENGE-PER-COMBAT-01). Supersedes R-ANCPASS2-08 and the count clause of '
      + 'R-ANCCINDY-01; R-AVENGE-PER-COMBAT-01 no longer covers these two.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin via the lead, 2026-11-19 (after #2793)', quote: "change both to the 'When x minions die' text so they carry over" },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.gildmaster.death / cindy.death (`carry: true`), ancientAvengeReset, batch5AfterCombat, cindyAfterCombat; packages/core/src/combat/simulate.ts carriedDue' },
    ],
    currentBehaviour: 'Conforms from 2026-11-19. Dev-only (the Ancients flag; Cindy is Duos only).',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/avengePerCombat.test.ts', 'packages/sim/src/ancientsGildmaster.test.ts', 'packages/sim/src/ancientsCindy.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: 'R-ANCIENT-CARRYOVER-02',
    title: 'Cassen × Ancient of Death: Avenge (5), still per combat',
    statement:
      'With the Ancient of Death, Cassen reads "Avenge (5): your commission pays out 1 turn sooner." (was Avenge (7)). It is '
      + 'still an Avenge, so it counts one phase only (R-AVENGE-PER-COMBAT-01): the 5th friendly death in a Shop phase or in '
      + 'a fight fires it, and Rune of Fury repeats a combat fire. Everything else is R-ANCCASSEN-01.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin via the lead, 2026-11-19', quote: 'Avenge (5): your commission pays out 1 turn sooner.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.cassen.death (avengeAdvanceCommission every 5)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-19. Dev-only (the Ancients flag).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsCassen.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: 'R-DISCO-02',
    title: 'Disco Dan can Freeze the Shop on turn 1',
    statement:
      "Disco Dan's turn 1 is a Setlist: the three locked Discovers, then End Turn. Buying, selling, rolling, leveling up, "
      + 'playing a card and the hero power are refused on that turn, but Freeze is not: once the Discovers are resolved he can '
      + 'freeze (and unfreeze) the turn-1 Shop to keep it for turn 2, exactly as any hero can. While a Discover is open, '
      + 'Freeze waits for the pick, as it does for every hero. The tier locks on his Setlist cards are unchanged.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report via the owner, 2026-11-20', quote: "disco dan's first actions are all locked but freeze shouldnt be" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts reduce (the Disco Dan wave-1 gate no longer lists 'freeze')" },
    ],
    currentBehaviour: 'Conforms from 2026-11-20. Before, the wave-1 gate refused freeze too, so the Freeze button did nothing on his turn 1.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/docbot/heroPowerStagers.test.ts'], lastVerifiedAt: '2026-11-20' },
  },
  {
    id: 'R-CASSEN-03',
    title: 'Cassen: a finished commission gives no max Gold',
    statement:
      'A Commission pays only its own job (Shed, House, Bridge, Castle, Zeppelin). It gives no max Gold and no Gold beyond the House\x27s 4, with '
      + 'any Ancient, the Ancient of Bonds\x27 second payout included. No text of the power or its picker mentions max Gold. Max Gold a run already '
      + 'earned from commissions before this change is kept. Everything else of R-CASSEN-02 stands.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25 (balance)', quote: 'Cassen - remove max gold for completing a commission' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts payCommissionOnce; packages/sim/src/recruit.ts commissionRewardOf / heroPowerText' },
    ],
    currentBehaviour: 'Conforms from 2026-11-25 (feat/game-breaker-and-balance). Supersedes the max Gold part of R-CASSEN-02.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsCassen.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-ANCJUGGLER-COIN-HAND-TEXT-01',
    title: 'Juggler × Ancients: a Carnival Coin in hand prints its live Gold and buff',
    statement:
      "A Carnival Coin held in hand prints exactly what its cast gives right now: the Ancient of Fortune's Gold, and its buff with the "
      + 'improvement the Ancient of War (per Coin cast) or the Ancient of Time (per Coin held at End of Turn) has banked, on top of spell power. '
      + 'The hand reads the same `carnivalCoinLive` value as the Shop, Discover and grant previews.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report with screenshot, 2026-12-02 (Juggler with the Ancient of War)', quote: 'this effect works but the spell doesnt show the increase in stats' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx handLiveOf (carnivalCoin); packages/ui/src/instView.ts instView passes live.carnivalCoin to liveCardText' },
    ],
    currentBehaviour: 'Conforms from 2026-12-02 (fix/carnival-coin-live-text). Before, the hand row never carried carnivalCoinLive, so a held Coin printed its base 1 Gold and +1/+1 while the cast paid more.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/carnivalCoinHandText1202.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-HERO-ROSSLER-TIP-01',
    title: 'Rossler\x27s hero power tooltip looks like every other hero\x27s',
    statement:
      'Hovering Rossler\x27s hero power opens the standard hero power tooltip at every point of the game: The Light with its rule and countdown before his turn 4 Choose One, '
      + 'the picked face after it. There is no separate card. What each face does is read on Hero Select and on the Choose One itself.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-22 (a picture of the hover card)', quote: 'Is rosslers hero power still looking shitty like that? I thought we fixed it. Make it look like the rest of the hero powers' },
      { kind: 'code', ref: 'packages/ui/src/StatusBar.tsx (.herotip)' },
    ],
    currentBehaviour: 'Conforms from 2026-12-22 (feat/ancient-plate). The 2026-12-15 fix covered only the time after the pick.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/rossler/rosslerFaces.test.tsx'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: "R-HERO-ROSSLER-01",
    title: "Rossler (22 Armor): The Light is a Start of turn 4 Choose One of two of three faces, kept for the game",
    statement:
      "Rossler has 30 Health and 22 Armor (16 until 2026-12-07); his power is The Light (the owner renamed it from \"Handsome, Intelligent and Charming\"; ids unchanged) (the owner's total: the 2026-12-01 +10 is already in every hero's number). His passive "
      + "power does nothing on turns 1 to 3 and prints the countdown to turn 4. At the Start of turn 4 (and on any later turn start "
      + "with no face picked while he still wields the power) a Choose One opens through the hero-power Discover (`powerOffer`, slot "
      + "`rossler`): two DISTINCT faces of Handsome, Intelligent and Charming, drawn off the run cursor (seeded; never Math.random). "
      + "The pick sets `rosslerFace` for the rest of the game: no second offer, and a second pick is refused. His power is out of "
      + "Mimic, Void and Power Shifter (`MIMIC_EXCLUDED`, `VOID_EXCLUDED`). The power's art is his default (RosslerHP) until the pick, "
      + "then the picked face's art on every surface (`rosslerPowerArtKey`; a foe, the scout card, spectators and replays read the "
      + "snapshot's `rosslerFace`). The Choose One shows each option with its own face art.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03", quote: "Rossler - 13 armor. Hero power - Handsome, Intelligent and Charming: Start of turn 4: Choose One" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (armor change)", quote: "16 total starting Armor" },
      { kind: 'owner-chat', ref: "Owner, Claude Code session, 2026-12-07", quote: "increase rossler's armor to 22" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (rename)", quote: "his hero power is now named \"The Light\"" },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03", quote: "he gets offered 2/3 of the hero power options at random." },
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (art)", quote: "use RosslerHP for the general art, then the pick replaces the art based on the selection" },
      { kind: 'code', ref: "packages/sim/src/rossler.ts; packages/sim/src/heroes.ts (rossler); packages/sim/src/reducer.ts mintPowerOffer / pickPower (slot rossler) / the turn setup; packages/ui/src/discoverEntrance/powerOffer.ts powerCardView; packages/ui/src/StatusBar.tsx; packages/ui/src/CombatOpponent.tsx; packages/ui/src/RailScoutShowcase.tsx" },
    ],
    currentBehaviour: "Built 2026-12-03. Judgement calls for the owner: a run that reaches turn 4 or later with no face (a restored save) is offered the Choose One at its next turn start; a Power Shifter that replaces his power cancels a pending offer.",
    example: "Turn 3 reads (1 turn to go). On turn 4 the Choose One offers Intelligent and Charming; he takes Charming, and the power shows the Charming art for the rest of the game.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-HERO-ROSSLER-02",
    title: "Rossler's Handsome: Avenge (3), fully heal your damaged minions, 4 times per combat",
    statement:
      "With Handsome picked, every 3rd friendly death in a fight (a per-combat Avenge, R-AVENGE-PER-COMBAT-01) restores every living "
      + "friendly minion below its max Health to that max. It fires at most 4 times per combat (owner 2026-12-06; was twice); Rune of Fury repeats a fire like every "
      + "hero Avenge, and a repeat (or a fire that found nobody hurt) spends a charge too. Each fire is ONE `heal` event and its own "
      + "beat: the replay sets each body's Health, and the bespoke restoration (`rosslerHeal/rosslerHealFx.ts`) plays on every healed ally, each Health number held to its own landing. "
      + "Combat only: nothing is damaged in the Shop. The power prints the live Avenge countdown and the fires left this combat, and wears them as badges (the shared Avenge disc: deaths since the last fire, 3, 2, 1, 0 on the paying death, back to 3; and a pill: 4 left down to 0 left, dimmed), read per beat from the replay's fold of the event log, so the player, a spectator, a replay and a Skip all show the same numbers. Owner: \"make sure the 2 left counts work correctly in real time\".",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03", quote: "Handsome: Avenge (3): Fully heal all damaged Allies in combat. (2 times per combat)" },
      { kind: 'owner-chat', ref: "Kevin, 2026-12-06 (Rossler balance pass)", quote: "Handsome: max triggers to 4" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts the rosslerHandsome avenge listener; packages/ui/src/choreo/score.ts healFx; packages/ui/src/useCombatReplay.ts onHeal; packages/ui/src/rosslerHeal/rosslerHealFx.ts + rosslerHealConfig.ts; packages/ui/src/rossler/rosslerBadges.ts (the live Avenge disc and fires-left pill)" },
    ],
    currentBehaviour: "Built 2026-12-03; 4 per combat since 2026-12-06. Judgement call: a fire with nobody damaged still spends a charge.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/ui/src/rossler/rosslerBadges.test.ts"], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: "R-HERO-ROSSLER-03",
    title: "Rossler's Intelligent: End of Turn, a copy of the first Shop spell you cast this turn",
    statement:
      "With Intelligent picked, End of Turn gives a plain copy of the FIRST SHOP spell cast this turn (`firstShopSpellThisTurnId`, owner 2026-12-06, was the last: the "
      + "R-SHOPSPELL-01 test, so never a Ruby, a Gift or a Clue; reset every turn). No Shop spell cast this turn, a full hand, or an "
      + "uncopyable spell: nothing. An End of Turn effect, so Chronos, Chrono Staff, Parliament and Rossler × Time repeat it, one "
      + "hero beat per fire. The power prints the spell it would copy right now.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03", quote: "Intelligent: End of Turn: Get a copy of the last Shop Spell you cast this turn." },
      { kind: 'owner-chat', ref: "Kevin, 2026-12-06 (Rossler balance pass)", quote: "Intelligent: get a copy of the first spell you cast this turn." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts applyEndOfTurnBody (Intelligent) / castSpell (firstShopSpellThisTurnId)" },
    ],
    currentBehaviour: "Built 2026-12-03; the first spell since 2026-12-06. Judgement call: \"the first spell\" stays a SHOP spell (a Ruby, Gift or Clue is never copied), as it was.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts"], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: "R-HERO-ROSSLER-04",
    title: "Rossler's Charming: when a friendly minion is attacked, it gains Ward, twice per combat",
    statement:
      "With Charming picked, when a swing winds up at a living friendly minion WITHOUT Ward, that minion gains Ward before the hit "
      + "lands (so the Ward takes that hit), for that combat. At most twice per combat; a charge is spent on a GRANT only, so a target "
      + "that already has Ward keeps the charge. Cleave and splash neighbours are not \"attacked\". Combat only: it is no longer a "
      + "Start of Combat effect, so Combat Prowess has nothing to replay. The power prints the Wards left this combat and wears them "
      + "as a pill, read per beat from the replay's fold of the event log (the `rosslerCharming` flags).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03", quote: "Charming: Start of Combat: Give 2 friendly minions Ward." },
      { kind: 'owner-chat', ref: "Kevin, 2026-12-06 (Rossler balance pass)", quote: "Charming: when an ally is attacked, give it ward. (2 times per combat)" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts resolveAttack (rosslerCharming, beside Pack Tactics); packages/ui/src/rossler/rosslerBadges.ts" },
    ],
    currentBehaviour: "Reworked 2026-12-06 (was Start of Combat, 2 random minions). Judgement calls: the Ward lands before the hit, so it blocks that attack; an already-Warded target does not spend a charge.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts"], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: "R-ANCROSSLER-01",
    title: "Rossler × Ancient of Death: an enemy death gives its Attack to a random friendly minion, 3 times per combat",
    statement: "When an ENEMY minion dies in combat (a Rise death included), a random living friendly minion gains the Attack it died with, a combat buff on its own beat, at most 3 times per combat (owner 2026-12-06; was twice). The power counts the gifts left this combat live.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "Death: When an enemy minion dies, a random friendly minion gains its Attack for this combat. (twice per combat)" },
      { kind: 'owner-chat', ref: "Kevin, 2026-12-06 (Rossler balance pass)", quote: "Ancient of death - 3 times per combat" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts rosslerCombatMods; packages/core/src/combat/simulate.ts deathWatchers (ancientRosslerFoeDeath)" },
    ],
    currentBehaviour: "Built 2026-12-03.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/sim/src/ancientProcs.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-ANCROSSLER-02",
    title: "Rossler × Ancient of Fortune: the first 2 minions you buy each turn each give a Shop spell of their Tier",
    statement: "The first 2 minions bought each turn (owner 2026-12-06, was the first 1; the shared buy count, counted since the pick) each also give a random Shop spell of that minion's Tier from the run's Shop spells; a Tier with none falls back to the nearest lower Tier that has some. A full hand gets none; a Starform buy counts as one of the two but gives nothing.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "Fortune: The first minion you buy each turn also gives a spell from its tier." },
      { kind: 'owner-chat', ref: "Kevin, 2026-12-06 (Rossler balance pass)", quote: "Fortune - first 2 minions" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts rosslerOnBuy (ancientOnBuy)" },
    ],
    currentBehaviour: "Built 2026-12-03. Judgement calls: \"a spell\" read as a Shop spell (never a Ruby or Gift); the lower-Tier fallback.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/sim/src/ancientProcs.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-ANCROSSLER-03",
    title: "Rossler × Ancient of War: Start of Combat, your left-most minion is Immune while attacking, twice per combat",
    statement: "At Start of Combat the left-most living minion gains two swings of Immune while attacking (Bounty Bot's `attackImmuneLeft`): its first two attacks that combat take no retaliation. Combat only, so Combat Prowess has nothing to replay.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "War: Start of Combat: Your left-most minion gains Immune while attacking. (Twice per combat)" },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientRosslerImmune" },
    ],
    currentBehaviour: "Built 2026-12-03. Judgement call: \"Twice per combat\" read as the first two attacks (the Immune Iggy wording).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/sim/src/ancientProcs.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-ANCROSSLER-04",
    title: "Rossler × Ancient of Genesis: End of Turn, an exact copy of the highest Health minion in the Shop",
    statement: "End of Turn gives an EXACT copy of the Shop minion with the most Health (as the Shop card shows it; ties: the left-most; never a spell or the Starform): its Shop buffs under their own names, its keywords and its Gilded state, at the stats the Shop card shows. A held (swapped-away) offer copies its preserved body. A full hand or an empty Shop: nothing. Repeated by every End-of-Turn multiplier, each fire its own beat.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "Genesis: End of Turn: Get an exact copy of the highest health minion in the shop. This keeps any stats/effects etc." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts ancientRunRosslerGenesis; packages/sim/src/recruit.ts applyEndOfTurnBody" },
    ],
    currentBehaviour: "Built 2026-12-03.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/sim/src/ancientProcs.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-ANCROSSLER-05",
    title: "Rossler × Ancient of Time: your End of Turn effects trigger an additional time, added to Chronos",
    statement: "Adds 1 to `endOfTurnRepeats`, the single End-of-Turn repeat boundary (R-CHRONOS-ALL-EOT-01), so every End of Turn effect fires once more. It ADDS to Chronos (Chronos 2 + Time 1 = 3; Gilded Chronos 3 + 1 = 4) rather than following Chronos' best-one-counts rule.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "Time: Your End of Turn effects trigger an additional time." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts endOfTurnRepeats; packages/sim/src/ancients.ts ancientRosslerEotExtra" },
    ],
    currentBehaviour: "Built 2026-12-03. Judgement call for the owner: added to Chronos (the brief preferred adding).",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-ANCROSSLER-06",
    title: "Rossler × Ancient of Bonds: Start of Combat, destroy your lowest Health minion and give its stats to 2 friendly minions",
    statement: "At Start of Combat the lowest-Health living minion (ties: the left-most) is destroyed through the real kill path (its Echo, Avenge counts and death watchers hear it), and two random OTHER living friendly minions each gain the Attack and Health it had, a combat buff. A lone minion has nobody to receive, so nothing is destroyed. Combat Prowess replays it in the Shop: a real Shop destroy, and the stats are permanent.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the lead, 2026-12-03 (Rossler's Ancients)", quote: "Bonds: Start of Combat: Destroy your lowest health minion and grant its stats to 2 friendly minions." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts ancientRosslerBonds; packages/sim/src/ancients.ts rosslerShopBonds" },
    ],
    currentBehaviour: "Built 2026-12-03. Judgement calls: each of the two gets the FULL stats (not split); a lone minion is spared.",
    enforcement: { kind: 'scenario', refs: ["packages/sim/src/heroRossler.test.ts", "packages/sim/src/ancientProcs.test.ts"], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-MEMBRANCE-NO-SPELL-01',
    title: 'Membrance\x27s Memory serves only the foe\x27s minions: no Shop spell',
    statement:
      'When Membrance uses Memory, the Shop becomes plain copies of the last opponent\x27s minions and nothing else: the Shop '
      + 'spell slot is emptied too, so no spell is offered until the next normal roll. The Starform keeps its pinned slot '
      + '(rule 3). Spells are not pooled, so nothing is returned to the pool for the spell.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-06 (screenshot: 7 Memory minions plus a spell)', quote: 'when membrance hero powers, it shouldnt have a spell, just the 7 minions.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts heroPower memory branch (s.spell = null)' },
    ],
    currentBehaviour: 'Conforms from 2026-12-06. Before, the spell slot kept its spell through a Memory restock.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/heroesBatchAug17.test.ts'], lastVerifiedAt: '2026-12-06' },
  },
  {
    id: 'R-ANCIENT-OFFER-PREVIEW-01',
    title: 'An Ancient option that names a card shows that card on hover',
    statement:
      'In the Ancient choice, hovering an Ancient option whose effect hands over or casts a named card floats that '
      + 'card beside the option, printed with its current values, so the player can read what they would get before they '
      + 'pick. An option that names no card opens nothing. The cards come from the effects of the pairing itself, so a new '
      + 'pairing that names a card previews it without a second list.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, Claude Code session, 2026-12-09', quote: "kindness's ancients should showcase the gift when hovering on them as an option." },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientOfferCardIds; packages/ui/src/ancients/AncientOffer.tsx (showRefs, the .anc-ref popup); packages/ui/src/Recruit.tsx (cardView = conjuredView)' },
    ],
    currentBehaviour:
      'Built 2026-12-09. The owner named Kindness (Death: Grave Invitation, War: Champion\x27s Regalia, Fortune: Royal '
      + 'Allowance). Judgement call, flagged to the owner: it is wired for every pairing whose effect carries a card, the '
      + 'reading the 2026-08-01 rune rule takes (a rune that references a card shows it on hover). Only the Ancient '
      + 'choice previews; the browse card on the meter and the Compendium do not.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/ancients/ancientOfferPreview.test.tsx'], lastVerifiedAt: '2026-12-09' },
  },
  {
    id: 'R-HS-NAME-ONE-ROW-01',
    title: 'The picked hero\'s name is always one row',
    statement:
      'In the hero pick ceremony the hero\'s name is always a single row, however long the name is. A name wider than its plate '
      + 'runs past it evenly on both sides instead of breaking onto a second line.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Mike), 2026-11-17, as recorded in heroCeremony.css', quote: 'Keshi the Protector' },
      { kind: 'fix-pr', ref: 'fix/ceremony-name-one-row: packages/ui/src/hero-select/heroCeremony.css (.hsc-name white-space)' },
    ],
    currentBehaviour: 'Conforms from 2026-12-19 (fix/ceremony-name-one-row). Written 2026-11-17 on feat/collection-show-all but left out of that branch\'s merge. The owner\'s report survives only as the CSS comment, so the quote is the name it records.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/hero-select/heroNameOneRow.test.ts'], lastVerifiedAt: '2026-12-19' },
  },
  {
    id: 'R-HERO-TOBIN-01',
    title: 'The Storyteller starts with Fable, whose adventure is one Quest that Evolves him',
    statement:
      'The Storyteller starts the game with Fable on the board: a 2/1 with no type that no pool offers and that can be sold. Turn 1 offers 3 '
      + 'different adventures with 3 different goals, rolled at random. The one picked is Fable\'s ONE Quest: the moment it is full, in any phase, he '
      + 'Evolves into that adventure\'s legend and keeps his stats. It never resets, and like every Evolve minion he is not a Quest minion for '
      + 'Bounty Board or Questie. Every goal is sized to finish between turns 7 and 10. His fight goals keep counting for the whole fight after he '
      + 'dies. Mimic, Void and Power Shifter never offer the power. All rolls come off the run cursor.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-27', quote: "let's simplify the storyteller hero - no more steps, just 1 quest like how other quest/evolve minions work, with an objectives aimed between turn 7-10" },
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-27 (earlier)', quote: 'I just want it to random roll objectives and player will determine which they think is best etc.' },
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-25', quote: 'Yea the minion can be sold' },
    ],
    currentBehaviour: 'Built 2026-12-27 (feat/two-heroes). Counts come from 296 ranked games; the ones with no direct record (buffs on Fable, his damage, Rally and Echo triggers) are estimates.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/story.test.ts'], lastVerifiedAt: '2026-12-27' },
  },
  {
    id: 'R-ANCTOBIN-01',
    title: 'Tobin\'s Ancients are Quests of his own, counted from the pick',
    statement:
      'Death: buy 9 cards (spells count), then the first friendly Echo of each combat triggers 2 additional times. Fortune: sell 6 '
      + 'minions, then Shop spells cost 1 Gold less for the game. War: attack 12 times with minions, then Discover a Tier 7 minion at 100/100. '
      + 'Time: buy 5 minions, then Discover an exact copy of a minion you control, once. Genesis: summon 13 minions, then Discover a Gilded minion of your most common type. Bonds: play a minion of 5 '
      + 'different types (never more than the game has; an every-type minion fills one missing type), then your minions count as every type, '
      + 'on your board and in your hand, in combat and for minions summoned there too. The count shows live on the power and leaves its counter when the Quest is complete.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-25', quote: 'Death - buy 9 cards: your first echo triggers 2 additional times in combat / Fortune - cast 6 shop spells: shop spells cost 1g less this game.' },
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-25 (same message)', quote: 'Bonds - play a minion of 5 different types: your minions count as every type.' },
      { kind: 'owner-chat', ref: 'Owner, Claude Code session, 2026-12-27', quote: 'the "all" should apply to all minions bought in hand as well, not just on board.' },
    ],
    currentBehaviour: 'Built 2026-12-25 (feat/quest-minion-hero). The owner has since written Death as each turn (Shop included) and Fortune as 8 sales on the workshop page; both wait for his go.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/story.test.ts', 'packages/sim/src/ancientProcs.test.ts'], lastVerifiedAt: '2026-12-25' },
  },
  {
    id: 'R-HERO-TRIBE-01',
    title: 'A hero built on one type is offered only where that type is active',
    statement: 'A hero whose power needs one type carries that type (`HeroDef.tribes`) and is offered only in a game whose active types include it: hero select in every mode, Practice, and the Mimic, Void and Power Shifter Discovers. Tiff needs Dragons, Fibbsy needs Kobolds (Rubies are theirs), Foreman Flint needs Dwarves. Generated rival seats do not read the gate.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29', quote: 'Reminder tiff/cubby’s are tribe specific heroes and can only be offered in locations with those tribes active' },
      { kind: 'code', ref: 'packages/sim/src/heroes.ts HeroDef.tribes / playableHeroes / practiceHeroes / powerDiscoverPool' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29 (Fibbsy gained the gate; Tiff and Flint had it). Every Season 1 location holds Dragons and Kobolds, so both are offered in all three today.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-01',
    title: 'Fibbsy × Ancient of Death: Avenge (3): get 2 Rubies.',
    statement: 'Avenge (3): get 2 Rubies. Deaths count in the Shop phase and in combat, each phase from 0.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-02',
    title: 'Fibbsy × Ancient of Fortune: Ruby Wealth costs 0 Gold.',
    statement: 'Ruby Wealth costs 0 Gold. Everything else about the power stays: 2 Rubies, twice a turn.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-03',
    title: 'Fibbsy × Ancient of War: Every 3 attacks by your minions, cast a Ruby on the attacker. It is permanent.',
    statement: 'Every 3 attacks by your minions, cast a Ruby on the attacker. It is permanent. The count carries over from one fight to the next. The Ruby\'s stats stay after the fight, on the board minion that attacked.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-04',
    title: 'Fibbsy × Ancient of Genesis: Ruby Wealth gets you 1 Special Ruby and 1 Ruby instead of 2 Rubies.',
    statement: 'Ruby Wealth gets you 1 Special Ruby and 1 Ruby instead of 2 Rubies. Every use gives one of each, both uses in the turn. The Special Ruby is random.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Fibbsy, Genesis)', quote: 'have it grant 1 special ruby and 1 regular ruby' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-05',
    title: 'Fibbsy × Ancient of Time: End of Turn: cast a Ruby on each of your minions.',
    statement: 'End of Turn: cast a Ruby on each of your minions. Each cast is a real Ruby cast, so it carries your Ruby bonus and counts for Ruby effects.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCFIBBSY-06',
    title: 'Fibbsy × Ancient of Bonds: Rubies you cast on a minion also cast on a minion next to it.',
    statement: 'Rubies you cast on a minion also cast on a minion next to it. It reads Rubies you cast from your hand, on your board and in the Shop row alike. Rubies cast by minions, runes or an Ancient do not spread.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.fibbsy.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-01',
    title: 'Tiff × Ancient of Death: Avenge (4): get a random Dragon.',
    statement: 'Avenge (4): get a random Dragon. Deaths count in the Shop phase and in combat, each phase from 0.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-02',
    title: 'Tiff × Ancient of Fortune: Dragon Tamer starts at 2 Gold instead of 5.',
    statement: 'Dragon Tamer starts at 2 Gold instead of 5. The discount works as before, and a use sets the price back to 2.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-03',
    title: 'Tiff × Ancient of War: Start of Combat: give your Dragons +3/+3 for each Dragon you have played this game.',
    statement: 'Start of Combat: give your Dragons +3/+3 for each Dragon you have played this game. Dragons played before the pick count. Only Dragons gain. The printed text shows the live amount.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Tiff, War)', quote: 'start of combat: give your dragons +3/+3 for each dragon you\'ve played this game' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-04',
    title: 'Tiff × Ancient of Genesis: Dragon Tamer also gets you a plain copy of a Dragon you did not pick. It is locked for 1 turn.',
    statement: 'Dragon Tamer also gets you a plain copy of a Dragon you did not pick. It is locked for 1 turn. The copy is plain and one of the other options of that Discover. With a full hand there is no copy.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Tiff, Genesis)', quote: 'but it is locked for 1 turn.' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-05',
    title: 'Tiff × Ancient of Time: Dragon Tamer becomes passive. Start of Turn: Discover a Dragon from your Shop tier.',
    statement: 'Dragon Tamer becomes passive. Start of Turn: Discover a Dragon from your Shop tier. Exactly your Shop tier, not up to it. The power can no longer be pressed.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Tiff, Time)', quote: 'from your tier' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCTIFF-06',
    title: 'Tiff × Ancient of Bonds: When you play a Dragon, give your other Dragons +2/+2.',
    statement: 'When you play a Dragon, give your other Dragons +2/+2. The Dragon you played gains nothing itself.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.tiff.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-01',
    title: 'Runesmith × Ancient of Death: Start of Combat: trigger your left-most Echo. With 3 runes, trigger it twice.',
    statement: 'Start of Combat: trigger your left-most Echo. With 3 runes, trigger it twice. The Echo triggers without a death. Exactly once below 3 runes, never once per rune.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Runesmith, Death)', quote: 'way very very strong' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-02',
    title: 'Runesmith × Ancient of Fortune: End of Turn: gain 1 Gold next turn for each rune you own.',
    statement: 'End of Turn: gain 1 Gold next turn for each rune you own. The Gold arrives at the start of the next Shop phase, on top of its income.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-03',
    title: 'Runesmith × Ancient of War: Start of Combat: give your minions +4/+4 for each rune you own.',
    statement: 'Start of Combat: give your minions +4/+4 for each rune you own. The printed text shows the live amount for the runes owned.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-04',
    title: 'Runesmith × Ancient of Genesis: When you get your third rune, Discover a Gilded minion.',
    statement: 'When you get your third rune, Discover a Gilded minion. It pays once a game. If 3 runes are already owned when the Ancient is picked, the Discover opens at once.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Runesmith, Genesis)', quote: 'discover a gilded minion when you equip your third rune' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-05',
    title: 'Runesmith × Ancient of Time: Start of Turn: get a random Shop spell for each rune you own.',
    statement: 'Start of Turn: get a random Shop spell for each rune you own. The runes are counted as the turn starts.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-06',
    title: 'Runesmith × Ancient of Bonds: When you play a minion, give your other minions of its type +1/+1 for each rune you own.',
    statement: 'When you play a minion, give your other minions of its type +1/+1 for each rune you own. The played minion gains nothing itself, and a minion with no type gives nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCRUNESMITH-07',
    title: 'No Ancient grants a Runeforge visit',
    statement: 'No Ancient pairing opens, adds or repeats a Runeforge visit, least of all on a repeating trigger. The visits stay the ones the schedule and the hero power give.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project chat, 2026-12-29', quote: 'we cant have a character like runesmith go to another runeforge, and especially not on avenge(x) where a player is theoretically granted 4+ runeforge visits. we need to ground these in the laws of the game so that they make sense' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runesmith' },
    ],
    currentBehaviour: 'Conforms. The Runesmith case is pinned: with every one of the six Ancients the visits are the same.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-01',
    title: 'Guardian × Ancient of Death: Avenge (3): give a random friendly minion Ward.',
    statement: 'Avenge (3): give a random friendly minion Ward. Deaths count in the Shop phase and in combat, each phase from 0. Only a minion without Ward is chosen.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-02',
    title: 'Guardian × Ancient of Fortune: Each turn, buy 1 minion for 1 Gold for each rune you own.',
    statement: 'Each turn, buy 1 minion for 1 Gold for each rune you own. One minion at 1 Gold a turn for every rune owned, so 3 runes make 3 cheap buys. Unused buys do not carry over.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-03',
    title: 'Guardian × Ancient of War: Start of Combat: give your left-most minion Taunt and +10/+10 for each rune you own.',
    statement: 'Start of Combat: give your left-most minion Taunt and +10/+10 for each rune you own. The printed text shows the live amount for the runes owned.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-04',
    title: 'Guardian × Ancient of Genesis: Discover a Tier 7 minion. It unlocks when you buy an Epic rune.',
    statement: 'Discover a Tier 7 minion. It unlocks when you buy an Epic rune. The minion sits in hand and cannot be played until an Epic rune is owned. Its lock says Epic rune. If one is already owned it is open at once.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-05',
    title: 'Guardian × Ancient of Time: Start of Turn: gain 2 free Refreshes for each rune you own.',
    statement: 'Start of Turn: gain 2 free Refreshes for each rune you own. The runes are counted as the turn starts.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCGUARDIAN-06',
    title: 'Guardian × Ancient of Bonds: End of Turn: give a minion of each type +3/+3 for each rune you own.',
    statement: 'End of Turn: give a minion of each type +3/+3 for each rune you own. One minion for each type you control, and no minion is chosen twice.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.runeguard.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-01',
    title: 'Harlan × Ancient of Death: Avenge (5): Buyout costs 1 Gold less.',
    statement: 'Avenge (5): Buyout costs 1 Gold less. Deaths count in the Shop phase and in combat, each phase from 0. The discounts add up until Buyout is used, then start over.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-02',
    title: 'Harlan × Ancient of Fortune: Buyout starts at 8 Gold instead of 11.',
    statement: 'Buyout starts at 8 Gold instead of 11. It still falls by 1 each turn, and a use sets it back to 8.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-03',
    title: 'Harlan × Ancient of War: When you use Buyout, give your minions +2/+2 for each card you take.',
    statement: 'When you use Buyout, give your minions +2/+2 for each card you take. Cards that did not fit in hand were not taken, so they do not count.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-04',
    title: 'Harlan × Ancient of Genesis: Buyout also gets you a plain copy of the highest tier minion it takes.',
    statement: 'Buyout also gets you a plain copy of the highest tier minion it takes. A tie takes the left-most. The copy goes to your board if your hand is full.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-05',
    title: 'Harlan × Ancient of Time: End of Turn: take the highest tier minion in the Shop for free.',
    statement: 'End of Turn: take the highest tier minion in the Shop for free. Buyout itself does not change. A tie takes the left-most. With a full hand nothing is taken. It is not a buy, so buy effects do not trigger.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'owner-chat', ref: 'Owner, note on the concept page, 2026-12-29 (Harlan, Time)', quote: 'make it take the highest tier minion in the shop for free' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCHARLAN-06',
    title: 'Harlan × Ancient of Bonds: After a Buyout, the new Shop is filled with your most common type.',
    statement: 'After a Buyout, the new Shop is filled with your most common type. Your most common type is read on your board as the new Shop is dealt. With no type on board, or one not active in this game, the Shop is an ordinary one.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.harlan.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-01',
    title: 'Odelle × Ancient of Death: If the minion you play in the middle has an Echo, trigger it.',
    statement: 'If the minion you play in the middle has an Echo, trigger it. The Echo triggers without a death. A middle minion with no Echo does nothing more.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.death' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-02',
    title: 'Odelle × Ancient of Fortune: Each Exhibition also gives you 1 Gold. Up to 3 each turn.',
    statement: 'Each Exhibition also gives you 1 Gold. Up to 3 each turn. The limit is 3 Gold a turn and starts over each turn.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.fortune' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-03',
    title: 'Odelle × Ancient of War: The minion you play in the middle also gains Ward.',
    statement: 'The minion you play in the middle also gains Ward. Only the middle minion gains it, not the two beside it.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.war' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-04',
    title: 'Odelle × Ancient of Genesis: Your first Exhibition each turn also gets you a random minion of a type you do not control.',
    statement: 'Your first Exhibition each turn also gets you a random minion of a type you do not control. Once a turn. A type active in the game that no minion on your board has.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.genesis' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-05',
    title: 'Odelle × Ancient of Time: End of Turn: trigger Exhibition for each minion that sits between two others of three different types.',
    statement: 'End of Turn: trigger Exhibition for each minion that sits between two others of three different types. Each minion that qualifies triggers it once, at the live Exhibition size.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.time' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-ANCODELLE-06',
    title: 'Odelle × Ancient of Bonds: Exhibition hits all your minions.',
    statement: 'Exhibition hits all your minions. Without it Exhibition hits only the three.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (after marking all six Keep)', quote: 'made changes - bake these then build the heroes that have 6/6' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ANCIENT_PAIRINGS.odelle.bonds' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnarchived1229.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-FX-BUYOUT-REFRESH-01',
    title: 'Buyout deals the new Shop in as a Refresh does; with the Ancient of Bonds the helpful threads leave the hero power',
    statement:
      'Harlan\'s Buyout is a Shop refresh, so it plays the normal Refresh animation: the old offers fade and the new ones drop in right to left, '
      + 'with the same landings. With the Ancient of Bonds, when the new Shop is filled with your most common type, the helpful Refresh animation plays too, '
      + 'but its threads leave Harlan\'s hero power button, not the Refresh button. With no type to fill it with, only the normal animation plays. '
      + 'It is presentation only and never blocks a click.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29', quote: 'Make sure Harlan’s hero power shows a normal shop refresh animation too' },
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29', quote: 'For the ancient that his refresh shows all of your type, copy the helpful refreshes animation but fire it from his hero power' },
      { kind: 'code', ref: 'packages/ui/src/buyoutRefreshFx.ts; packages/ui/src/helpfulRefreshFx.ts sendThreads' },
    ],
    currentBehaviour: 'Conforms from 2026-12-29. A Mimic or other hero using Buyout gets the normal animation too.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/buyoutRefreshFx.test.tsx'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-HEROBAL-01',
    title: "Hero numbers, 2026-12-29: armor for five heroes, Rounded Spellbook starts at 2 Gold, Summit unlocks at 65",
    statement:
      "Armor: Hunch 15, Ayse 18, Underdweller 23, Gorr 25, Membrance 20. Hunch: Rounded Spellbook starts at 2 Gold (then 1 less each turn, never below 0), on turn 1, after each use and on the turn another hero adopts it. Brackus: the Tier 7 minion from Summit is locked until 65 Gold is spent this run, for an adopter too; the Ancient of Genesis adds its 40 on top (105).",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "hunch: armor to 15, hero power starts at 2g instead of 3g" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "brackus: lower the gold required to unlock minion to 65" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "ayse: armor to 18, hero power only requires 2, was 3" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "underdweller: armor to 23, ancient of bonds buff to +8/+8, improves by 8/8" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "gorr: armor to 25 and ancient of bonds to +5/+5 from +2/+2, improves by 5/5" },
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "membrance -> armor to 20, ancient of war to 4 cost instead of 6 cost," },
      { kind: 'code', ref: "packages/sim/src/heroes.ts (armor, SPELLBOOK_START_COST, SUMMIT_LOCK_GOLD)" },
    ],
    currentBehaviour: "Conforms from 2026-12-30. Was: armor 25 / 25 / 19 / 23 / 18; 3 Gold; 70 Gold. A run already going keeps the lock its pick was stamped with.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/heroBalance1229.test.ts', 'packages/sim/src/adoptedPowerCosts.test.ts', 'packages/sim/src/docbot/heroPowerStagers.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-MERRIN-01',
    title: "Merrin gains a Pocket Magic charge every 10 friendly deaths, counted across fights",
    statement:
      "While you hold Pocket Magic, every friendly minion that dies counts, in a fight or in the Shop, on one count that carries from fight to fight and turn to turn. Every 10th death banks a charge. A charge is one more use of Pocket Magic after the turn's own use, at the power's normal price. Charges stack and are kept until used; a use that cannot be paid keeps the charge. The power prints how many deaths are left and how many charges are banked, live during a fight, and the button shows the number of uses once there are 2 or more.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "merrin: hero power gains a charge every 10 friendly deaths. (counts progress through combats)" },
      { kind: 'code', ref: "packages/sim/src/pocketCharge.ts; packages/sim/src/reducer.ts heroPower (pocketUse) + the combat settle; packages/sim/src/recruit.ts (Shop deaths, live text); packages/ui/src/StatusBar.tsx" },
    ],
    example: "Six friendly minions die in one fight and six in the next: one charge is banked and the count reads 2 of 10. This turn Pocket Magic can be used twice, for 1 Gold each.",
    currentBehaviour: "Conforms from 2026-12-30. Builder readings, flagged to the owner: a charge still costs 1 Gold, charges stack and never expire, and Shop deaths count too.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/pocketCharge.test.ts', 'packages/ui/src/pocketChargeButton.test.tsx'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-PETE-01',
    title: "Pete: every 2 Refreshes the 2 right-most Shop minions are from the tier above",
    statement:
      "Every 2nd Refresh, Contrabanana replaces your 2 right-most Shop minions with minions from the tier above your Shop tier (the top tier at the top). It never replaces a spell, a Ruby, the Starform, or a token a card added to the Shop (Indy's Golden Monkey): it takes the next minion to the left instead. The button counts to 2 and glows one Refresh before.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "pete -> every 2 refreshes instead of 3, and make it the 2 right most are the tier above instead of 1" },
      { kind: 'code', ref: "packages/sim/src/reducer.ts roll + upgradeRightmostOffer; packages/sim/src/heroes.ts CONTRABANANA_EVERY / CONTRABANANA_COUNT; packages/sim/src/powerArmed.ts" },
    ],
    currentBehaviour: "Conforms from 2026-12-30. Was every 3 Refreshes and 1 minion, and it could replace a Golden Monkey.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsPete.test.ts', 'packages/sim/src/powerArmed.test.ts', 'packages/ui/src/powerArmedGlow.test.tsx'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCPETE-08',
    title: "Pete × Ancient of Genesis: get an Indy, and your Indys need only 4 Refreshes",
    statement:
      "With the Ancient of Genesis, the pick gives you a plain Indy (the minion), to hand or the board when the hand is full. Every Indy you have, plain or Gilded, now or later, adds its Golden Monkey every 4 Refreshes instead of 5. Its text and its counter print 4. An Indy already there keeps its Refreshes, up to one short of 4.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "ancient of genesis - get an Indy, your Indy's only require 4 refreshes." },
      { kind: 'code', ref: "packages/sim/src/ancients.ts pickGetCard + indyEvery / ancientIndyEvery; packages/sim/src/recruit.ts onShopRefreshAddToShop; packages/ui/src/cardText.ts" },
    ],
    currentBehaviour: "Conforms from 2026-12-30. Replaces \"Contrabanana upgrades your 2 right-most Shop minions\", which is the power itself now (R-PETE-01).",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsPete.test.ts', 'packages/ui/src/indyRefreshes.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCPETE-09',
    title: "Pete × Ancient of Time: End of Turn, each minion in a frozen Shop goes up 1 tier, and the Shop stays frozen",
    statement:
      "With the Ancient of Time, at End of Turn a frozen Shop has each of its minions replaced, in place, by a random minion 1 tier higher. The Shop stays frozen, so the new minions are there next turn. A minion already at the top tier you can reach stays as it is, and spells, Rubies and the Starform are left alone. A Shop that is not frozen is untouched. It has its own End-of-Turn beat and repeats with End-of-Turn repeats.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "ancient of time - end of turn: upgrade frozen units in the shop by 1 shop tier. (remains frozen)" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts eotElevateFrozenShop / ancientRunPeteElevate; packages/sim/src/shop.ts elevateShop (minionsOnly, keepAtCap); packages/sim/src/recruit.ts recurringEotEffects" },
    ],
    currentBehaviour: "Conforms from 2026-12-30. Builder reading, flagged to the owner: a top-tier minion is kept, not re-rolled.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsPete.test.ts', 'packages/sim/src/ancientProcs.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCAYSE-07',
    title: "Ayse × Ancient of Bonds: completing Lucky Seat gives your left-most and right-most minions +5/+6",
    statement:
      "With the Ancient of Bonds, each time Lucky Seat pays its reward your left-most and right-most minions gain +5/+6 permanently. A lone minion is both ends and gains it once. Each extra Lucky Seat payout (Rune of Wishbone) gives it again.",
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-29 (hero balance)', quote: "Bring back the earlier version" },
      { kind: 'code', ref: "packages/sim/src/ancients.ts luckySeatBuffsEdges / ancientOnEnchantedBuy" },
    ],
    currentBehaviour: "Conforms from 2026-12-30. The first version of this pairing (R-ANCAYSE-06, retired 2026-11-16), back because Lucky Seat itself now needs 2 cards.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsAyse.test.ts', 'packages/sim/src/ancientProcs.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-HERO-LINE-01',
    title: 'Every playable hero speaks a line when picked in Hero Select',
    statement:
      'Every hero a player can be offered, Duos heroes included, has its own spoken selection line, and it plays when that hero is picked in Hero Select. '
      + 'A new hero ships with one, and nobody hears it for the first time in the game: Kevin or Mike picks it from drafts.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, project thread, 2026-12-29 (hero selection lines)', quote: 'what heroes dont have selection voicelines? please make them' },
      { kind: 'owner-chat', ref: 'Same thread, 2026-12-30 (the picks, from three voices with two lines each)', quote: 'The Storyteller: voice 2, "Gather round! Have I got a story for you."' },
      { kind: 'code', ref: 'packages/ui/src/audio/heroes/<heroId>.mp3, played by sfx.heroSelect (packages/ui/src/sfx.ts)' },
    ],
    currentBehaviour: 'Conforms from 2026-12-30. The Storyteller, The Shard Weaver and Priestess had none before. The test checks that the file exists; that a person heard it first is by convention.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/heroSelectLines.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ANCUNDER-07',
    title: 'Underdweller × Ancient of Bonds: the copy that completes a triple counts, and the Gilded minion keeps both gains',
    statement:
      'With the Ancient of Bonds, a copy that arrives in your hand and completes a triple (or any Gild made from copies) is still a copy of a minion you control. '
      + 'Both copies gain the current +X/+X, then they Gild, so the Gilded minion carries both gains, and X improves. '
      + 'If the left-most matching board minion did not go into the triple, it keeps its own gain. A triple made with no copy on the board gives nothing.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), project thread, 2026-12-30 (decision card: what Ancient of Bonds gives when the copy completes a triple)', quote: 'Buff both copies, then Gild' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientNoteTriple / ancientOnCardsGained; packages/sim/src/reducer.ts checkTriples' },
    ],
    currentBehaviour: 'Conforms from 2026-12-30 (player report). Before, the copies combined ahead of the action boundary that looks for arrivals, so the copy that completed a triple gave no stats and did not improve the power.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsUnderdweller.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-SOULKEEPER-REPEAT-01',
    title: 'Underdweller\'s repeated Discover offers the same dead',
    statement:
      'When Underdweller\'s power happens more than once from one press (Rune of the Wishbone), every Discover it opens offers minions that died last combat, never a minion from the whole pool. A minion that died twice is twice as likely but is offered once.',
    domain: 'heroes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, Ascent project thread, 2027-01-01 (the code review page; his picks of what to fix)', quote: 'Fix: Underdweller + Rune of the Wishbone' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts soulkeeper; packages/sim/src/recruit.ts the \'pool\' Discover' },
    ],
    contentIds: ['rune_wishbone'],
    currentBehaviour: 'Conforms since 2027-01-01. Before, the second Discover offered any minion of your Shop tier or lower.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/heroesBatchAug16.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
];
