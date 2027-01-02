/**
 * APPROVED RULES — domain `persistence`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const PERSISTENCE_RULES: GameRule[] = [

  // ── "THIS TURN" temporal scope (owner ruling 2026-08-27, decided on q-carry-demand-encore) ─────────────
  {
    id: 'R-TURN-01',
    title: '"This turn" runs from shop through that turn\'s combat',
    statement:
      'A turn is the shop phase PLUS the combat that ends it: an effect or tally scoped to "this turn" '
      + 'remains live and consumable through that turn\'s combat, and expires at the start of the next shop '
      + 'turn. So turn-scoped state a combat trigger can consume (Shout extras, per-turn tallies a '
      + 'Start-of-Combat or combat-triggered effect reads) must reach that combat — evaporating at the '
      + 'shop/combat boundary is a defect. Standing rule, applied retroactively to existing effects.',
    domain: 'persistence',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat',
      ref: 'q-carry-demand-encore (REVISE, 2026-08-27)',
      quote: '\'This turn\' terminology runs from shop through that turn\'s combat, and ends at the start of the next shop turn. so this effect should absolutely carry over into combat. use this language and logic moving forward and to retroactively fix issues.',
    }],
    currentBehaviour:
      'Enforced by the carry-over lane (carryOver.test.ts sweeps every per-turn reducer reset through a real '
      + 'combat; excuses in CARRY_OVER_EXCUSED cite this rule) plus the printed-text sweep '
      + '(thisTurnRule.test.ts classifies every content def whose text says "this turn"). Demand an Encore '
      + 'was the one violation found on 2026-08-27 and now carries via questCombatMods.encoreExtra.',
    enforcement: {
      kind: 'scenario',
      refs: [
        'packages/sim/src/shoutCarryOver.test.ts',
        'packages/sim/src/docbot/carryOver.test.ts',
        'packages/sim/src/docbot/thisTurnRule.test.ts',
      ],
      lastVerifiedAt: '2026-08-27',
    },
  },
  {
    id: 'R-ENGRAVE-01',
    title: 'Every combat stat gain resolves through the one buff chokepoint — Engrave sees all of them',
    statement:
      'Engrave (the EG keyword, and the Transcendant adjacency aura "while alive and adjacent") is resolved at the '
      + 'moment stats are gained, inside the single combat buff path. So EVERY combat stat gain — rune grants at '
      + 'Start of Combat included — must go through that path; a gain applied by direct assignment is invisible to '
      + 'Engrave and evaporates at carry-back. Warding\'s tripled Health on a warded Dragon beside a '
      + 'Transcendant carries back like any other gain. Ordering is not the question: there is no "before the '
      + 'Engrave" — the aura is read live on each gain.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'fix-pr', ref: '#1377 (Bug Board 7130a89b, 2026-09-09)', quote: 'rune of warding does not work with a dragon and transcendance. i believe "start of combat" occurs before transcendants engrave effect' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts ctx.buff — the Transcendant adjacency read (owner respec 2026-08-17)' },
    ],
    cardText: '**Ward.** Adjacent **Dragons** are **Engraved**.',
    contentIds: ['d2_transcendence', 'rune_warding'],
    currentBehaviour:
      'Conforms — #1377: Warding\'s tripling calls `ctx.buff` once per rune copy (it was the last Start-of-Combat rune '
      + 'grant applying stats by hand). Every other SoC rune grant already went through `ctx.buff`.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/runeWardingEngrave.test.ts', 'packages/core/src/combat/simulate.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-HAND-02',
    title: 'A card buffed in hand keeps the buff — permanently, in every phase',
    statement:
      'A stat buff that lands on a card IN YOUR HAND is permanent, whatever phase granted it. A combat effect '
      + 'that buffs a hand card mid-fight leaves that card buffed in the next shop and for the rest of the run, '
      + 'exactly as a recruit-phase hand buff does. It is also shown as it happens: the replay grows the hand '
      + 'card on the beat the buff fires, not when the fight settles.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-09 (this ruling)', quote: 'cards buffed in hand are always permanent. so if something buffs a card in hand during combat, that card in hand retains the buff. the buff also needs to show in real time like all of our other effects do.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts ctx.buffHand → CombatResult.playerHandBuffs; packages/sim/src/reducer.ts settle (addBuff onto the run hand); packages/ui/src/useCombatReplay.ts handBuffsShownThrough' },
    ],
    currentBehaviour:
      'Conforms (built with the ruling, 2026-09-09). Combat reaches the hand through ONE verb, `ctx.buffHand`: it '
      + 'logs a `handBuff` event and accumulates `playerHandBuffs`, which settle applies to the run hand with '
      + '`addBuff` (attributed to the granting body). The arena verbs `handMinions` / `buffHand` give both phases '
      + 'the same body — the shop adapter buffs the hand cards directly. The hand row adds the reached deltas '
      + 'on the beat of each buff and drops them at settle, when the permanent buff is in the run hand itself. '
      + 'No shipped card buffs the hand mid-fight yet; `deathrattleBuffHandTribe` is the first factory on the '
      + 'channel, and the scenario drives it through simulate() with an injected probe card.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/handBuffInCombat.test.ts', 'packages/ui/src/useCombatReplay.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-PROV-01',
    title: 'Every stat names its source — runes included; the shop channel is never anonymous',
    statement:
      'Every stat a minion carries beyond its printed base names the individual source that granted it — the card, '
      + 'the spell, or the specific RUNE ("Reinvestment: +4/+4"), never a catch-all ("Tavern", "Shop Stats", '
      + '"Staff of Guel" standing in for the whole channel). The run-wide shop channel keeps a per-source ledger that '
      + 'sums to the channel exactly; a bought minion\'s buff breakdown prints one line per source; a rune that feeds '
      + 'the channel can show what it alone has given. Doc Bot holds the ledger to the channel after every action.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (Rune of Reinvestment ask)', quote: 'this should also be part of docbot\'s oracle. we should be extremely specific from where stats and buffs came from, referencing individual runes if necessary. it\'ll help to parse out bugs.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts creditShopBuffSource / applyRunShopBuff; packages/sim/src/reducer.ts (buy path: one addBuff per ledger source; combat carry-back credits playerTavernBuyGainSources); packages/core/src/combat/simulate.ts tavernBuyGainSources' },
    ],
    currentBehaviour:
      'Conforms — 2026-09-10: the ledger (`tavernBuyBonusSources`) is written by every channel writer; the buy path '
      + 'bakes one line per source; the Reinvestment badge reads its own line (shop) and the live summon count (combat). '
      + 'Before this the channel was one anonymous pair relabelled "Staff of Guel" at buy time.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/docbot/conservationLaws.test.ts', 'packages/ui/src/tallyCoverage.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-HOLD-01',
    title: 'A displaced minion keeps the Shop buffs it accrues while it sits on an offer',
    statement:
      'A minion stashed on a Shop offer (Darah\'s Displace) is an offer like any other: a Veinstorm Ruby, a Fortify, '
      + 'a targeted spell and a rune\'s shop enchant all stamp it. Every path that hands it back to the player, the '
      + 're-buy, the swap back, a Lasso, a Requisition and Harlan, restores those accrued buffs on top of the body\'s '
      + 'own, each under its own source name, and the shop row displays the total the restore will actually hand back.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-21 (displaced Chimerus report)', quote: 'i swapped chimerus to shop and used veinstorms and it did not buff it' },
      { kind: 'fix-pr', ref: 'PR #1615 — packages/sim/src/recruit.ts restoreHeldOffer (one helper for both restore paths); packages/ui/src/Recruit.tsx shopView held branch + heldOfferLedger' },
    ],
    contentIds: ['chimerus'],
    currentBehaviour:
      'Conforms — 2026-09-21 (PR #1615). Both restore paths used to rebuild the body from the stashed card alone '
      + 'and never read the offer\'s buffs, so every offer-level gain vanished on the way back; only `golden` had '
      + 'been patched (2026-07-29). The row used to render the stashed body alone, so the stamp was invisible too.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/displacedOfferBuffs.test.ts', 'packages/ui/src/heldOfferView.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-SNAP-01',
    title: 'The recorded final board is the POST-SETTLE board',
    statement:
      'The board a finished run records for the Career row, Recent Games and the Hall of Champions is the run board '
      + 'as it stands after the final combat SETTLES, which is exactly what the next shop would have opened with. '
      + 'Everything the settle writes to the run board is in, Engraved growth and permanent buffs among them. '
      + 'Combat-only state is out: temporary Start-of-Combat buffs, shields, and bodies summoned during the fight.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-21 (final snapshot ask)', quote: 'can we make it so that the final snapshot is actually what a fresh board would look like after that final combat, so that it carries the in-combat buffs for boards that carry them' },
      { kind: 'fix-pr', ref: 'PR #1617 — packages/ui/src/store.ts run-end block records `endStateBoard(next)` instead of the start-of-combat board' },
    ],
    currentBehaviour:
      'Conforms — 2026-09-21 (PR #1617). The recorded board used to be the last combat\'s START-OF-COMBAT board '
      + '(`socBoard` merged onto the end-state snapshot), so it showed SoC buffs, shields and summons but none of '
      + 'the gains made during the fight, because those land on the run board only when `settleCombat` runs. The '
      + 'pin covers four cases: an Engraved carry-back present, combat-only buffs, shields and summons absent, the '
      + 'course-victory path settling first, and the lobby path. The general claim rests on `endStateBoard(next)` '
      + 'reading the settled run board, so any carry-back the settle writes is structurally included.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/finalBoardPostSettle.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-REPORT-01',
    title: 'The Balance Report reads one set, never a sandbox, and exports exactly what it shows',
    statement:
      'The player Balance Report reads ONLY ladder runs of the ACTIVE card set. A telemetry row that carries no '
      + 'set stamp is read as set 1, the codebase-wide legacy default, and is never substituted with the live '
      + 'set; the real value is backfilled by SQL, by the owner, and only where the row\'s own shop offers agree '
      + 'with that set (a row that saw a card outside the set\'s pool is never stamped into it). A Scene Builder '
      + 'sandbox run never uploads telemetry, whatever mode the loaded run kept, and every uploaded row is '
      + 'stamped with its set and its source so a sandbox row could never pass for a ladder row even if a '
      + 'gate slipped. The export is built from the SAME filtered rows the screen renders, through the same '
      + 'pure functions, so the file and the screen can never disagree. Every placement delta the report prints '
      + '(cards, heroes, runes, shop tiers) comes from ONE implementation, placementImpact, and every aggregate '
      + 'table the screen shows appears in the export with every column named in the readme; a section removed '
      + 'from the screen leaves the export and the readme with it.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (the Balance Report rework)', quote: 'fix up our balance report. it should only have data for the active set in it, and nothing from scene builder. also make the export export everything so that an ai can analyze all of the data for me at once.' },
      { kind: 'code', ref: 'packages/sim/src/playerReport.ts (applyReportFilters, telemetrySetOf, isLadderRow, buildBalanceExport); packages/sim/src/runTelemetry.ts telemetrySourceOf; packages/ui/src/store.ts the run-end telemetry gate; packages/ui/src/remoteBoards.ts BALANCE_SELECTS + the upload ladder' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22. The run-end block was already gated on the sandbox flag (#1236, 2026-08-26) '
      + 'and the rig launches under mode practice (#1385), so no sandbox row had ever uploaded; the gate is now '
      + 'repeated on the telemetry upload itself and every row is stamped set_id + source (on the flat row and '
      + 'inside derived). The report filters in @game/sim, the header prints the set and the counts, and Export '
      + 'all serialises the same filtered rows. Legacy rows read as set 1; the runbook backfills them to set 2 only '
      + 'where no shop offer lies outside set 2\'s pool (a 2026-09-22 read-only probe found four live rows carrying '
      + 'set-3-only cards; they stay unstamped and the runbook lists them). A stamp the client wrote inside derived '
      + 'is read on the flat rung (derived->>setId) until the columns exist, and the derived payloads are fetched '
      + 'by id for the surviving rows only, after the flat rows render. Round 2 (same day): heroImpact, runeImpact '
      + 'and tierImpact spread the shared placementImpact stats (the owner ask: "apply the same updates to heroes, '
      + 'runes, shop tiers"), goldEconomy replaces goldCurve with per-round start / spent / unspent by placement '
      + 'bucket, and Card Demand left the screen, the export, the readme and the sim together.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/reportFilters.test.ts', 'packages/sim/src/balanceExport.test.ts', 'packages/sim/src/cardImpact.test.ts', 'packages/sim/src/reportImpact.test.ts', 'packages/ui/src/telemetrySandboxGate.test.ts', 'packages/ui/src/balanceFetch.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-CAREER-01',
    title: 'The Career page trends MMR over rated runs, with an All time window',
    statement:
      'The Career page\'s Performance Trends carry an MMR line: one point per rated run in the window, plotted '
      + 'as the rating the run settled to (the same scalar the Seasonal Ranked crest prints), oldest first and '
      + 'exactly as recorded, never a running mean; the line ends on, and headlines, the live rating (R-CAREER-02). A '
      + 'run with no settled rating (practice, unrated, a row the settle stamp never reached) contributes no '
      + 'point and is never drawn as 0, while a real 0 is a point. The window tabs are 7, 30 and 90 days and All '
      + 'time; All time applies no lower bound at all and is bounded only by the rows the page fetches. The three '
      + 'rate lines beside it keep their running-mean smoothing.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (the Career page\'s Performance Trends panel)', quote: 'add to the performance trends an "MMR" line graph that tracks mmr over time. also add an "All time" tab so there is 7/30/90 days and all time.' },
      { kind: 'code', ref: 'packages/ui/src/careerData.ts (trendSeries: the mmr series via rawSeries, TrendWindow \'all\', mmrAxisOf); packages/ui/src/remoteBoards.ts CAREER_LIGHT_SELECT rating_after:entry->>ratingAfter; packages/ui/src/Career.tsx (the MMR chart, first in the panel; the All time tab); the value is settle_rank\'s stamp on run_history.entry.ratingAfter (schema.sql)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22 (the feature PR). The rating plotted is the server\'s settle stamp on the '
      + 'history row (entry.ratingAfter, projected as rating_after on the light select); since #1594 the client '
      + 'never writes it, so an unstamped row reads null and is skipped. Plotting the line raw rather than as a '
      + 'running mean is the implementation\'s reading of "tracks mmr over time" (a rating is a state, not a rate; '
      + 'the 2026-09-20 smoothing ruling was for the three rate lines), decided 2026-09-22 and open to the '
      + 'owner\'s correction. The axis is snapped to whole divisions (250 MMR since the MMR ladder, 2026-11-28; 100 before) around the window\'s ratings. All '
      + 'time reads the newest 1000 light rows the page fetches (FETCH_LIMIT), which is every run any account has '
      + 'today. A season reset inside a window is drawn as the drop it is.',
    example:
      'A player takes five bottom-half finishes on the Bronze I floor (0 MMR each), then climbs 16, 56, 40, 46, '
      + '86, 100, 110. The 30d MMR line reads 0, 0, 0, 0, 0, 16, 56, 40, 46, 86, 100, 110 with the headline 110 on '
      + 'a 0 to 200 axis; the Avg Placement line beside it is still a running mean.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/careerData.test.ts', 'packages/ui/src/Career.test.tsx', 'packages/ui/src/careerFetch.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-STATS-TRIBE-01',
    title: 'A final board is a tribe\'s board only with a majority; otherwise it is a menagerie',
    statement:
      'The label a run is filed under in the balance stats (the saved dominantTribe) is the tribe that holds a majority of the '
      + 'final board: more than half of its minions (4 of 7, 3 of 5). A two-tribe minion counts for both tribes. An all-types '
      + 'minion counts for every tribe that has a real member on the board. Neutral minions count toward the board size and no '
      + 'tribe. A board with minions and no majority tribe is filed under "menagerie". An empty board is filed under nothing. '
      + 'The Career never shows menagerie as a tribe. The label is stamped once when the run ends; runs recorded before this '
      + 'rule keep the old label (the biggest tribe, no minimum).',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (the question)', quote: 'How does our balance stats recognize a demon board or a dragon board etc' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (the ruling)', quote: 'I feel like it should be majority of board by tribe. If it is split, maybe it should count as menagerie?' },
      { kind: 'code', ref: 'packages/ui/src/runHistory.ts (tribalBoardTribe, MENAGERIE)' },
    ],
    currentBehaviour: 'Conforms, built 2026-12-10 (feat/stats-tribal-board-bar). Old rows are not relabelled.',
    example: '2 Demons, a Dragon and 2 neutral minions: a menagerie (it was a Demon board before). 4 Demons of 7: a Demon board. 3 Demons and 3 Dragons: a menagerie.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/tribalBoardBar.test.ts'], lastVerifiedAt: '2026-12-10' },
  },
  {
    id: 'R-CAREER-02',
    title: 'The Career MMR chart always ends on the live rating the Seasonal Ranked crest prints',
    statement:
      'The MMR chart\'s headline is always the player\'s current rating, the same number the Seasonal Ranked crest '
      + 'beside it prints. When the newest rated run in the window settled to a different number (a settlement that '
      + 'wrote no career row moved the rating since), the line closes with one extra "now" point at the current '
      + 'rating. Historical points are never rewritten, and the "now" point is not counted as a run. With no rated '
      + 'run in the window the chart stays empty while the headline still shows the current rating.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner decision 2026-10-03 (the chart read 250 while the crest read 210)', quote: 'Should the MMR chart end on your live rating? yes' },
      { kind: 'code', ref: 'packages/ui/src/careerData.ts (trendSeries liveRating, endOnLive); packages/ui/src/Career.tsx (liveMmr = the crest\'s rank scalar or bare rating; TrendChart counts runs without the now point)' },
    ],
    currentBehaviour:
      'Conforms since 2026-10-03. Before it the headline and last point were the newest stamped ratingAfter, which '
      + 'lagged the crest whenever a settlement (for example the abandon settle, switched off in #1920) wrote no '
      + 'stamped history row. While a viewed player\'s rank is still loading, the chart shows the stamped series.',
    example:
      'Runs in the window settled to 230 and then 250, and a later settlement with no career row dropped the rating '
      + 'to 210. The chart draws 230, 250, 210 and its headline reads 210, matching the crest. The footer says 2 runs.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/careerData.test.ts', 'packages/ui/src/Career.test.tsx'],
      lastVerifiedAt: '2026-10-03',
    },
  },
  {
    id: 'R-REPORT-02',
    title: 'Every new run starts a fresh live observer: one derived payload holds one run',
    statement:
      'The live balance derivation (`beginDerive` / `observeAction` / `finishDerive`) and the flat telemetry log '
      + 'are per-run observers. Every door a run starts through (the hero picker for a lobby, Ascent or Practice, '
      + '`newRun`, a tutorial, `clearRun`, the Scene Builder rigs) primes BOTH against that run\'s opening state, '
      + 'so the `derived` payload an upload carries holds exactly the uploaded run\'s events: `gold`, `offers`, '
      + '`boards`, `acquisitions` and `upgrades` never carry an earlier run\'s rows in front of their own and a '
      + 'stream\'s wave never drops. A RESUMED run keeps the observers its save carries. The report\'s read side '
      + 'keeps `ledgerSegment` (the last wave-monotone segment) so rows uploaded before this fix still read as '
      + 'one run.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (reset the live derive state between runs)', quote: 'The live derived telemetry ... accumulates across runs in one browser session. A read-only probe of the 114 live rows on 2026-09-22 found that 53 payloads\' gold[], boards[] and offers[] contain earlier runs\' events in front of the uploaded run\'s own ... make every new run (newRun, lobby create, resume of a different run id) start from a fresh state.' },
      { kind: 'code', ref: 'packages/ui/src/store.ts freshObservers (spread into pickHero, newRun and startTutorial beside RANK_SLICE_RESET; clearRun and the sandbox rigs already reset); packages/sim/src/runDerive.ts beginDerive; packages/sim/src/playerReport.ts ledgerSegment (the read-side guard for older rows)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22. Until then only `clearRun` and the sandbox rigs reset the observers; the hero '
      + 'picker, `newRun` and `startTutorial` installed a new run and kept the previous run\'s `deriveState` and '
      + '`telemetryLog`, so a session that played several runs stacked them into one payload (53 of 114 live rows; '
      + 'one row held three runs; `combats` did not stack because it is keyed per wave from the run). The three '
      + 'doors now spread `freshObservers(run)`; the read-side `ledgerSegment` stays for the rows already banked.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/deriveResetBetweenRuns.test.ts', 'packages/ui/src/telemetrySandboxGate.test.ts', 'packages/ui/src/flushSaveDerive.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-REPORT-03',
    title: 'The Balance Report prints associations under honest labels and never a survival statistic as card power',
    statement:
      'Every placement comparison the Balance Report prints is an ASSOCIATION among the runs observed, labelled '
      + 'as what it is: the raw buyer association (buyers against every other placed run, kept unchanged for '
      + 'audit continuity), the sample-weighted association (the same delta shrunk for a thin sample), the '
      + 'relative raw association within tier (secondary, never called a survival correction), the exposed '
      + 'diagnostic (both sides restricted to runs whose own shop offers included the card; a diagnostic, never '
      + 'the adjusted estimate) and the adjusted association (buy against pass inside the first affordable shop '
      + 'offer, stratified on round band by shop tier inside a balance epoch, buyers weighted, supported strata '
      + 'only). The exposure fixture is the contract: late-round eligible runs whose buyers and skippers place '
      + 'identically plus early eliminations that never saw the card make the raw delta negative while the '
      + 'exposed and adjusted comparisons stay zero. Where no stratum holds both a buyer and a skipper the '
      + 'adjusted association is unavailable, never zero, and such a row is never ranked as the worst card. '
      + 'One primary observation per run per card; an unaffordable offer is not a rejection; a later purchase '
      + 'never relabels an earlier pass; a prior acquisition excludes the run. Every stream is read by its last '
      + 'wave segment. A Welch interval is printed only on the metric it belongs to and only with the documented '
      + 'minimum on each side, never collapsed. The evidence label (insufficient, candidate for review, supported '
      + 'association) needs both group sizes and the unique players behind them, so duplicating one player\'s '
      + 'runs raises neither; no label means confirmed overpowered. Missing or malformed placements never count '
      + 'toward a placement finding. The balance epoch is a filter, defaulting to the build\'s own revision or the '
      + 'newest, and older revisions are never pooled in silently: an epoch under the minimum reads as '
      + 'insufficient current data with an explicit historical toggle. The flat fetch pages every eligible row '
      + 'and states its cap and truncation; the export carries schema version 2 with the scope, the quality '
      + 'counts, the fetch coverage and the per-metric exclusions, and a version-1 column is never redefined '
      + 'under a shipped version. No display name, account id or raw player key is written into a table or into '
      + 'the export\'s runs (each run carries a per-file alias that preserves the unique-player count); unique '
      + 'players are keyed by run_telemetry.player_key (a server-side hash of the account id, 2026-09-23) on '
      + 'every count, evidence label, sensitivity toggle and export alias, and by the display name only as a '
      + 'labelled fallback on a backend that has not run that migration.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'The owner\'s balance-analytics handoff, 2026-09-22 (kept outside the repo)', quote: 'The existing raw delta arithmetic is correct, but comparing buyers with all nonbuyers systematically rewards survival and card access. Preserve raw metrics under honest labels, separate coherent balance versions, expose sample/coverage weaknesses, and add offered-run diagnostics followed by comparable decision-opportunity analysis where telemetry supports it.' },
      { kind: 'owner-chat', ref: 'The same handoff, section 8, acceptance tests', quote: 'create late-round eligible runs where buyers and skippers have identical placement distributions, plus early eliminations that could never encounter the card. Raw delta becomes negative; the eligible comparison stays zero.' },
      { kind: 'code', ref: 'packages/sim/src/reportCohorts.ts (segmentByWave, exposedDiagnostic, shopEpisodesOf, adjustedAssociation, welchInterval, evidenceLabel, dataQuality, epochsOf, accountKey / displayNameKey / playerKeyFor); packages/sim/src/playerReport.ts (cardImpactWithCoverage, performanceSortValue, scopeReport, EXPORT_SCHEMA_VERSION, buildBalanceExport, playerAliases); packages/ui/src/remoteBoards.ts fetchRunTelemetry (paged; the player_key rung and playerKeyBasis); packages/ui/src/BalancePanel.tsx; supabase/migrations/2026-09-23-player-key-drop-seat-results.sql' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22. The audited export (110 Set 2 runs) reproduces every version-1 column to '
      + 'rounding and the handoff\'s section-2 diagnostic exactly (Mysterious Joker raw -2.76 reads +0.0018 among '
      + 'the 62 buyers and 9 skippers that saw it; Black Belt Brian -1.92 reads +1.5077 among 52 and 10; Sea '
      + 'Urchin 47 exposed of 49 raw buyers). Stage C (player-cluster bootstrap, false-discovery screening) is '
      + 'deferred: with two display names behind 100 of 110 runs it would manufacture confidence, and the '
      + 'evidence banner, the export readme (howToRead) and the devlog say so. The export\'s runs carry '
      + '"player N" aliases in place of the display name (2026-09-23 review fix). Since 2026-09-23 unique players '
      + 'are counted by player_key (the owner ran the generated md5(user_id) column on the live backend; 120 rows, '
      + '8 distinct keys): the fetch reads it on its own select rung and reports playerKeyBasis, every cohort '
      + 'call, the prolific toggle and the export alias key on it, the banner prints "N players" (or "N display '
      + 'names (proxy: backend not migrated)" on the fallback), and the raw key never enters the export.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/reportCohorts.test.ts', 'packages/sim/src/balanceExport.test.ts', 'packages/sim/src/cardImpact.test.ts', 'packages/sim/src/reportImpact.test.ts', 'packages/sim/src/reportFilters.test.ts', 'packages/ui/src/balanceFetch.test.ts', 'packages/ui/src/noEmDashPlayerText.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },

  // ── The FX workbench keeps what it loads (owner ruling 2026-09-24, found building the gild) ────────────
  {
    id: 'R-FXSAVE-01',
    title: 'A def saved from the FX workbench keeps every setting it was loaded with',
    statement:
      'Loading an effect definition into the FX workbench and saving it again never changes it. Every layer '
      + 'setting the def carried (its arc, arc upward, minimum arc and per-recipient stagger, its travel window, '
      + 'anchor parts and timing, the author\'s mute / solo / layer name, and every parameter) is written back '
      + 'exactly, and a setting the author never touched is never added. The workbench reads a def on the same '
      + 'terms as the game\'s own def loader, so what an author tunes is what players see.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Gild redesign session, 2026-09-24 (approving this rule as proposed)', quote: 'approve it - i want to adjust the def settings myself though' },
      { kind: 'owner-chat', ref: 'Gild redesign session, 2026-09-24 (the goal the fix protects)', quote: 'i wish so badly to be able to create this effect in the fx workbench' },
      { kind: 'fix-pr', ref: 'https://github.com/kcodea/ascent/pull/1689 (feat/gild-trail-fx)' },
      { kind: 'code', ref: 'packages/ui/src/fx/ui/sessionState.ts arcFields (toEditorLayer + toStoredLayers); packages/ui/src/fx/defStore.ts coerceLayer' },
    ],
    currentBehaviour:
      'Conforms at the LAYER level as of 2026-09-24. Before that, toEditorLayer (load and session restore) and '
      + 'toStoredLayers (save) copied layer fields one by one and dropped `bow` and `stagger`, so loading a def '
      + 'and saving it again wiped its arc and cascade (verified on heavy-beam: stagger 120 came back as '
      + 'nothing); both now go through one arcFields(), which also carries the new `bowUp` / `minArc`. The pin '
      + 'round-trips a layer carrying EVERY field, typed Required<StoredEditorLayer>, so a new layer field fails '
      + 'the typecheck until it is added there. PARTIAL at the DEF level: seed, slot, ease, loop mode, '
      + 'followSource, label and tags ride Workbench.loadDef and toStoredDef (whose writing half and label/tag '
      + 'carry are pinned in defStore.test.ts), but the component\'s reading half is not pinned end to end.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/fx/ui/sessionState.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  // ── By-card edits reach bindings.json, once per save (owner ask 2026-09-25) ──────────────────────────────
  {
    id: 'R-FXSAVE-02',
    title: 'Effect assignments made in the FX Library are saved to the game in one explicit save that always succeeds',
    statement:
      'Every effect or sound an author assigns to a card in the FX Library (By card) plays straight away, and '
      + 'is written to the game\x27s bindings file only when the author presses Save all edits, together with '
      + 'every other pending assignment and imported sound, in one write that reloads the page once. The save '
      + 'accepts every kind of assignment the game itself can play, so a valid edit is never silently lost.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'FX Library session, 2026-09-25', quote: 'can we not have it automatically refresh the server every time something new is added? id much rather put a "Save all edits" button in the bottom left below the Set 1,2,3 options with a big orange button' },
      { kind: 'fix-pr', ref: 'https://github.com/kcodea/ascent/pull/1728 (feat/fxlib-save-all-edits)' },
      { kind: 'code', ref: 'apps/web/fxDefsPlugin.ts BINDING_FAN_OUTS; packages/ui/src/fx/ui/LibraryBrowser.tsx saveAllEdits; packages/ui/src/fx/pendingDefs.ts; packages/ui/src/choreo/bindings.ts hasUnsavedBindings' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-25. Before, every By-card edit POSTed the whole table immediately, and the dev '
      + 'server rejected it (400) whenever any row used the `struck` / `buffed` / `buffedOn` fan-outs, which its '
      + 'whitelist had never learned, so no By-card edit had reached the file since those arrived; they lived only '
      + 'in the browser\x27s session overlay. The page refresh the owner saw came from importing a sound, whose new '
      + 'def file in the globbed defs folder reloads the page. Now edits apply live and wait; imported sound defs '
      + 'are parked (fx/pendingDefs.ts, survives a reload); Save all edits sends every write in parallel. Pinned: '
      + 'the committed bindings.json must pass the endpoint and its fan-out list must equal the reader\x27s '
      + '(fxDefsPlugin.test.ts), plus the unsaved signal and the parked defs. The button itself was checked live '
      + '(one save, one reload, the file written), not by a test.',
    enforcement: {
      kind: 'scenario',
      refs: ['apps/web/fxDefsPlugin.test.ts', 'packages/ui/src/choreo/unsavedBindings.test.ts', 'packages/ui/src/fx/pendingDefs.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  // ── Match details: the whole lobby at the moment your game ended (owner ask 2026-09-28) ─────────────────
  {
    id: 'R-MATCH-01',
    title: 'Match details show every player in your lobby and the board they had when your game ended',
    statement:
      'After a lobby game (Ranked or Practice), the end screen offers Match details: every seat of the lobby in '
      + 'placement order, each with its hero, name, placement (or that it was still in when you went out), the '
      + 'round it went out or Winner, and its health when your game ended. Choosing a seat shows the board it had '
      + 'at that moment: your knockout round, or the final round when you won. A seat that went out earlier shows '
      + 'the board it went out with. The caption says which moment the board is from. The boards are the ones the '
      + 'lobby actually fielded, recorded once when your game ends and never recomputed, and they wear their '
      + 'the skins of their owners only through the Show opponent skins setting. The same record is saved with the match, '
      + 'so the match history in the Career can show it again; an older match without it says the details were not '
      + 'recorded. Under the selected board the panel shows that seat\x27s rune choices at that moment, and a seat whose run is '
      + 'currently on the Hall of Champions wears a small gold crown. The panel holds still: its size never depends on a '
      + 'scrollbar or on which seat is selected.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (the Match details feature request)', quote: 'at the end game screen add a "match details" button to see the players in the lobby and the ability to click and see what their boards were when you died or won' },
      { kind: 'owner-handoff', ref: 'Player request on Discord, relayed by the owner 2026-09-28', quote: 'i placed 6th but wanted to see what everyone else looked like at the time of my loss' },
      { kind: 'owner-chat', ref: 'Match details review on 5173, 2026-09-28', quote: 'the match details looks solid once the jittering is fixed and runes are added to the view so you can see their rune choices' },
      { kind: 'owner-chat', ref: 'Match details review, 2026-09-28', quote: 'can we also add a little crown emblem on the match details screen if any of these boards is currently a hall of champions board?' },
      { kind: 'code', ref: 'packages/sim/src/lobby/matchDetails.ts (buildMatchDetails, parseMatchDetails); packages/ui/src/store.ts matchDetailsOf (run_history.entry.match, practice_games.replay.match); packages/ui/src/matchDetails/MatchScoreboard.tsx; packages/ui/src/Career.tsx (LobbyToggle, LobbyPanel)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-28 (the feature PR). The record is built in the deferred run-end blocks, BEFORE the '
      + 'play-out of the fight ledger, from the same driver call the lobby used to field each board '
      + '(prepare(round) ?? finalBoard()). It is compact (card id, stats, Gilded, keywords, identity and the baked '
      + 'live text; about 4 to 6 KB for a full table, capped at 16 KB; 24 KB since R-MATCH-BUFFS-01 added the buff breakdown) and rides existing JSON: the ranked '
      + 'run_history entry and the replay payload of the practice row, so no migration. Seats still standing when you '
      + 'went out have no placement yet and read as Top N / Still in; the lobby is not played out for them. '
      + 'Generated seats carry their handle and are not tagged; the Practice bot table is tagged Bot. Titles are '
      + 'only known for your own seat. JITTER (fixed 2026-09-28): with full-text cards the board cards hung out of their tiles, '
      + 'the panel scrolled, and since the tiles are sized off the panel width the scrollbar fed back into the overflow; board '
      + 'cards are now pinned compact, the gutter is reserved, scroll anchoring is off and the strip has one height. The crown '
      + 'reads the Hall screen\x27s own query once per panel open (cached for the session once it answers).',
    example:
      'You are knocked out 6th in round 11 by Rook. Match details list the five players still in (by health, '
      + 'Rook marked as the one who knocked you out), then you, then the seats that went out before you. It opens '
      + 'on the round 11 board of Rook ("Their board when you were knocked out, round 11"); the 8th place seat shows '
      + 'the board it went out with in round 5.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/lobby/matchDetails.test.ts', 'packages/ui/src/matchDetails/matchDetails.test.tsx', 'packages/ui/src/matchDetails/runEndMatch.test.ts'],
      lastVerifiedAt: '2026-09-28',
    },
  },
  // ── A finished fight reopened by Continue can always be left (owner ask 2026-09-28) ──────────────────────
  {
    id: 'R-RESUME-01',
    title: 'A fight that was already settled and is reopened by Continue always offers End Combat, and applies nothing twice',
    statement:
      'When a run is reloaded on the combat screen after its fight has already been settled (the damage landed '
      + 'before the reload), Continue plays the fight back and then enables End Combat, win or loss, so the run can '
      + 'always leave the screen. Leaving applies no damage, Armor, Resolve, placement or rating a second time, and '
      + 'the hero strike is not replayed for damage already taken. A reload during a fight that had NOT settled '
      + 'yet still plays normally: the strike lands once and End Combat waits for it.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'bug report relayed by the owner, 2026-09-28', quote: 'a lost fight that was already settled and is then reopened with Continue never enables the End Combat button, so the run can\x27t leave that screen' },
      { kind: 'fix-pr', ref: 'fix/end-combat-after-continue' },
      { kind: 'code', ref: 'packages/ui/src/endCombatGate.ts endCombatReady; packages/ui/src/Recruit.tsx ShopControls' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-28. Before, a loss held End Combat until the hero-strike sequence reached its end, '
      + 'but that sequence early-returns on `combatSettled` (correctly: the blow was already dealt), so on a '
      + 'restored settled loss it never started and the gate never opened. Wins and draws were never held. Now a '
      + 'loss that was settled before any strike began is ready once the replay ends. Pinned: the gate cases and a '
      + 'save round trip that settles, reloads and resolves without a second charge, including the elimination '
      + 'case (endCombatGate.test.ts). The reload itself was checked live on a Practice run, not by a test.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/endCombatGate.test.ts'],
      lastVerifiedAt: '2026-09-28',
    },
  },
  {
    id: 'R-ENGRAVE-02',
    title: 'An Engraved minion keeps its combat gains even if it died in that fight',
    statement:
      'An Engraved minion keeps every stat it gained during a fight, win or lose, even when it died in that fight. '
      + 'Dying does not undo Engrave: the gains carry back to the run board exactly as they would for a survivor. '
      + 'A minion that is not Engraved keeps none of its combat gains, alive or dead.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Rules-wiki review, 2026-09-29 (asked whether a dead Engraved minion should keep its gains)', quote: 'yes this is intended. that is the entire point of the engraved mechanic' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts playerPermaBuffs carry-back (reads every minion on the fight board, the fallen included)' },
    ],
    currentBehaviour: 'Conforms: the carry-back reads every fight-board minion, dead ones included, and a Rise does not clear the gains.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/engravedKeepsGainsWhenDead.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-ENGRAVE-03',
    title: 'An Engraved minion also keeps the keywords its primary body gains in combat',
    statement:
      'Extends R-ENGRAVE-02 and R-BUFF-PHASE-01 from stats to keywords. A keyword an Engraved minion GAINS during combat '
      + '(applied by the simulator in the fight: Start of Combat, on attack, on kill, a combat aura or rune) is added to '
      + 'its run board card permanently, win or lose, alive or dead. Kept keywords: Taunt, Ward, Resilient Ward (with its '
      + 'Ward), Execute, Flurry, Rise, Rebirth, Cleave, Immune, Stealth, Critical Strike. Not kept: Engraved itself (a '
      + 'one-fight Engrave stays one fight) and the trigger labels (Rally, Slaughter, Start of Combat, Consume, Fodder, '
      + 'Magnetic). A keyword the body opened the fight with is not a gain: never duplicated, and that covers every '
      + "next-combat-only keyword cast in the recruit phase (banked Field Maneuvers / Last Stand / Executioner's Edge, "
      + 'Marked Target, a Maw of the Pit Ward, a Lord of the Risen Rise, a Whisper keyword), which expire as before. A '
      + 'keyword gained and then lost in the same fight (a broken Ward) still carries back; losing a keyword it already had '
      + 'never changes the card. Only the PRIMARY body counts: a Rise return is a fresh combat-only copy (R-RISE-06) and '
      + 'a summoned copy has no run card, so their gains never carry back; a Rebirth is the same body (as for stats, owner '
      + 'confirmed 2026-10-21 that Rebirth gains DO carry, per R-RISE-06). REGAINS (owner 2026-10-21): the keyword is tracked '
      + 'through the fight, not only "on the starting list". A keyword the body opened with only TEMPORARILY (BoardMinion '
      + '`tempKeywords`: a Maw Ward, a Lord of the Risen Rise, a Whisper keyword; plus anything stamped on at combat start, '
      + 'such as a banked next-combat keyword) that it LOSES and then regains from a combat-time effect while Engraved '
      + 'carries back, and its temporary mark is dropped so it stays (Foamguard regaining a one-fight Ward included). The '
      + 'temporary starting copy itself never counts (never lost, or lost and never regained). A PERMANENT keyword lost and '
      + 'regained changes nothing. Never duplicated. The '
      + 'Shop card shows the keyword, the fight recap shows "+Ward", and a Gild keeps it. Both sides, one code path, so '
      + 'lobby snapshots and Versus settle the same way.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21 (Engrave keeps keywords)', quote: 'change the engrave mechanic to also include keywords gained in combat. Therefore if a minion is engraved and gains ward, they gain that ward permanently, so they would carry it back from combat. Remember, if a risen minion gains something like ward or stats, that is technically a new copy of that minion and that would not carry back. Only if the first/primary copy gains keywords or stats. This does not include the spells that grant a next combat only keyword, since those are technically cast during recruit phase. However, if we introduced a spell that did grant keywords or stats at start of combat, those would count.' },
      { kind: 'owner-chat', ref: 'Owner confirmations 2026-10-21 (gained-then-lost, lost-own, Shop pill + recap beat, Gild)', quote: '1. Yes carries back 2. Correct 3. Yes 4. Yes' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21 (a lost temporary keyword regained in combat)', quote: "yea if it re-gained in a 'legit' way it should carry back" },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts engraveKwStart baseline + engraveKwPerm / engraveKwLost regain tracking + scanEngravedKeywords (sampled on every emit) + carryBacksFor permaKeywords; packages/core/src/types.ts ENGRAVE_KEEPS_KEYWORDS + playerPermaKeywords; packages/sim/src/reducer.ts settleCombat playerPermaKeywords (drops tempShield / tempReborn / whisperKeywords marks) + tempKeywordsOf in playerBoardMinions; packages/sim/src/versus/mirror.ts; packages/ui/src/fightRecapData.ts engravedKeywordChip' },
    ],
    currentBehaviour: 'Conforms from 2026-10-21. Before, Engraved carried back combat stat gains only; and until the regain fix (same day) a temporary starting keyword lost and regained in combat kept nothing.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/engravedKeepsKeywords.test.ts', 'packages/sim/src/engraveKeywords1021.test.ts', 'packages/ui/src/fightRecapData.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-PERSIST-EMAIL-01',
    title: "A player's email is never readable by other players",
    statement:
      'The email a player signs up with is stored on their profile but is never readable through the public or '
      + 'signed-in client roles. Other profile columns (name, tag, rank, level, title) stay readable. The client '
      + 'writes its own email but never reads any email back.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-29 (pool investigation found profiles.email readable with the anon key; owner ran the fix)', quote: 'ran the sql' },
      { kind: 'code', ref: 'supabase/migrations/2026-09-29-hide-profile-email.sql (column-level SELECT grant without email)' },
    ],
    currentBehaviour: 'Conforms since 2026-09-29: an anon read of profiles.email or select=* is refused; the display, rank and progression columns still read.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/profileEmailPrivate.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-PERSIST-01',
    title: 'Continue only resumes a started lobby game, never the retired course format',
    statement:
      'A saved run (and the title Continue button) exists only once the player has picked a hero and the game has '
      + 'started. Leaving from the title, the Practice setup screen or the hero picker writes nothing, so the next '
      + 'Play starts fresh. Only a lobby run (Play, Practice or the tutorial) may be saved or resumed: a saved run '
      + 'in the retired 17-round course format is discarded at load and no Continue is offered, and no menu path '
      + 'creates a course run.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Bug report 2026-09-30 (quit from hero select, Continue opened a Round 1/17 course run)', quote: 'remove the wave format option entirely, and only create a continue option if the player selects a hero and starts a game.' },
      { kind: 'code', ref: 'packages/ui/src/store.ts isResumableRun + flushSave isPreRun guard + pickHero always createLobbyRun' },
    ],
    currentBehaviour: 'Conforms since 2026-09-30: flushSave refuses pre-run states, writeSave/loadSave refuse lobby-less runs, and the Ascent/Rift course entry points are gone.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/continueNoLegacyCourse.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-LEDGER-01',
    title: 'A lobby fight never records a result against a board the player did not fight',
    statement:
      'The retired course mode kept a per-board fight ledger (board_results) keyed on the wave-first opponent-pool '
      + 'pick. No live mode fights that pick: a lobby (and the tutorial) fights the seat it is paired with. So no '
      + 'fight writes a board_results row; the real per-fight record of a lobby is the fight ledger written at run end.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-14 (remove the old wave mode)', quote: 'there are remnants of the old wave based mode that you can outright remove. we do not use that mode ever anymore and dont need it anywhere. make sure it doesnt break our lobby/versus modes though' },
      { kind: 'code', ref: 'packages/ui/src/store.ts dispatch (the faceOmen recordFightResult call removed); remoteBoards.ts recordFightResult deleted, queued fight items dropped' },
    ],
    currentBehaviour: 'Conforms since 2026-10-14. Before, every lobby and tutorial round wrote one row crediting the unfought pool pin (nextOpponent).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/waveModeLiveBugs.test.tsx'], lastVerifiedAt: '2026-10-14' },
  },
  {
    id: 'R-NET-OUTBOX-01',
    title: 'A finished run\'s boards, telemetry, Career row and fights are never silently lost, doubled or downgraded',
    statement:
      'At run end the boards, the telemetry row, the Career row and the fight-ledger rows go through a durable outbox: '
      + 'stored first, sent at once, and kept until the server takes them. A network failure, a timeout or a busy '
      + 'server keeps the write and retries it later (on a timer, when the network returns, when a session starts). '
      + 'Every write carries a key the server dedupes on (a board\'s id, the run\'s seed and finish time), so a retry '
      + 'never stores a row twice. A write the server refuses for good, or one still failing after five tries, is '
      + 'reported to the server\'s failure log. A row is sent whole: it is never re-sent with fewer columns because of '
      + 'an error, and a board played unrated always arrives unrated. Writes stay bound to the account they were played '
      + 'under; a run finished with no session is sent by the next session, its boards unrated.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (Supabase cleanup scope)', quote: "scope out a massive supabase clean up so that we're running really cleanly across the board" },
      { kind: 'code', ref: 'packages/ui/src/net/runOutbox.ts (policy + IndexedDB store); packages/ui/src/remoteBoards.ts uploadBoards / uploadRunTelemetry / uploadRunHistory / recordLobbyFights / flushRunOutbox; supabase/migrations/2026-11-07-durable-run-uploads.sql (upload_key indexes, report_write_failure, ops.events)' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-28 (idempotency once the migration is applied; until then the client falls back to the plain '
      + 'insert). Before, each write was one attempt with the error swallowed, a failed item was dropped from the offline '
      + 'queue, and the board and telemetry "fallback ladders" re-sent poorer rows on ANY error: 2 unrated boards landed '
      + 'as rated and 10 telemetry rows lost stamps in 16 days.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/net/runOutbox.test.ts', 'packages/ui/src/net/durableUploads.db.test.ts', 'packages/ui/src/uploadQueue.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-ENDSCREEN-01',
    title: 'A lobby, tutorial or Gauntlet end screen does none of the work of the retired course screen',
    statement:
      'The end screen picks its screen first (tutorial, Gauntlet, lobby) and only that screen works anything out. The '
      + 'retired course screen is gone: no end screen shows a Line verdict, build tags or round pips of a 17-round '
      + 'course, and none replays the whole action log to draw itself.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-14 (remove the old wave mode)', quote: 'there are remnants of the old wave based mode that you can outright remove. we do not use that mode ever anymore and dont need it anywhere. make sure it doesnt break our lobby/versus modes though' },
      { kind: 'code', ref: 'packages/ui/src/EndScreen.tsx EndScreen (dispatch) + FinalWarbandScreen' },
    ],
    currentBehaviour: 'Conforms since 2026-10-14. Before, every non-practice end screen ran replayRun, buildTags and lineResult above its early returns. The course screen itself was deleted 2027-01-02.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/waveModeLiveBugs.test.tsx'], lastVerifiedAt: '2027-01-02' },
  },
  {
    id: 'R-PERSIST-CLOUD-01',
    title: 'A signed-in player can continue a saved game on any device they are signed in on',
    statement:
      'For a signed-in (non-guest) player, the saved game is also stored on their account: at the start of each shop '
      + 'phase, on Save & Quit and when the tab is hidden. The local save is always written first and offline play is '
      + 'unchanged; the upload retries until it lands. On the title, a newer account copy (or one with no local copy) '
      + 'becomes the Continue, resuming exactly the saved run, its lobby and its pinned opponents included. Guests stay '
      + 'on their device only.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Feature request 2026-09-30 (plan approved the same day)', quote: 'if a player is playing on one device and they save/quit, can we allow that to be picked up from another device they are signed in on?' },
      { kind: 'code', ref: 'packages/ui/src/cloudSave.ts + store.ts (writeSave / flushSave upload, syncCloudAtTitle, adoptCloudRun); supabase/migrations/2026-09-30-saved-runs.sql' },
    ],
    currentBehaviour: 'Conforms since 2026-09-30 once the owner runs the saved_runs SQL; before that the feature detects the missing table and stays local-only.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/crossDeviceSaves.test.ts', 'packages/ui/src/cloudSave.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-PERSIST-CLOUD-02',
    title: 'A saved game is played on one device at a time and newer progress is never overwritten',
    statement:
      'Pressing Continue claims the game for that device. A save from a device holding an older copy is refused by the '
      + 'server, and that device stops the game and offers to load the newer copy or return to the menu. No path lets '
      + 'an older copy replace newer progress.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Feature request 2026-09-30 (plan approved the same day)', quote: 'if a player is playing on one device and they save/quit, can we allow that to be picked up from another device they are signed in on?' },
      { kind: 'code', ref: 'put_saved_run (revision-checked write/claim) + store onCloudMoved / CloudMovedModal' },
    ],
    currentBehaviour: 'Conforms since 2026-09-30 (with the SQL applied).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/crossDeviceSaves.test.ts', 'packages/ui/src/cloudSave.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-PERSIST-CLOUD-03',
    title: 'A finished game clears its saves everywhere and never comes back as Continue',
    statement:
      'When a game ends (or its save is discarded), the account copy is cleared along with the local one, so Continue '
      + 'disappears on every device. A local copy of that same game left on another device is dropped at its title, '
      + 'not resumed and not uploaded again.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Feature request 2026-09-30 (plan approved the same day)', quote: 'if a player is playing on one device and they save/quit, can we allow that to be picked up from another device they are signed in on?' },
      { kind: 'code', ref: 'clear_saved_run + store run-end / clearRun cloudSave.endRun + decideAtTitle discard-local' },
    ],
    currentBehaviour: 'Conforms since 2026-09-30 (with the SQL applied).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/crossDeviceSaves.test.ts', 'packages/ui/src/cloudSave.test.ts'], lastVerifiedAt: '2026-09-30' },
  },
  {
    id: 'R-REPORT-04',
    title: 'Balance Report fields come from live capture, never from re-simulating a lobby run as an Ascent run',
    statement:
      'Every field of the telemetry row of a lobby run is captured LIVE: round wins from the history of the run itself (every '
      + 'round counted), the shop tier at the end of each wave covering exactly waves 1 to the final wave, and the quests '
      + 'and runes offered and picked, recorded as the run is played. Replaying the action log through a plain run is '
      + 'never a source for a lobby run (it has no lobby seats and goes off course from the first combat); it remains '
      + 'only the labelled fallback for a run resumed from a save that predates live capture. Rows uploaded before live '
      + 'capture are read from the best source per field (the live derived payload before the replay), every tier '
      + 'series is cut at the live final wave, and each exported run says which source each field came from and what '
      + 'is still inferred. Each run is stamped with its matchmaking regime (band table, strength formula, band asked '
      + 'for and used); older runs infer it from their build or date and are labelled inferred. The report and the '
      + 'export can be scoped to one regime and one client build.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner reply 2026-10-03 to the Balance Report export audit (runs[].wins wrong on 31 of 36 rows of one epoch, tierByWave short or long on 32, no regime stamp)', quote: 'yes fix these issues' },
      { kind: 'code', ref: 'packages/sim/src/runTelemetry.ts (recordTelemetryAction live tier + choices, lobbyRunTelemetry, currentRegime); packages/sim/src/reportSources.ts (bestSources, withBestSources, resolveRegime, KNOWN_BUILD_ERAS); packages/sim/src/playerReport.ts (applyReportFilters, ExportedRun build / regime / sources, EXPORT_SCHEMA_VERSION 3); packages/sim/src/reportCohorts.ts (ReportScope regime + build, dataQuality.sources); packages/ui/src/store.ts the lobby telemetry upload; packages/ui/src/remoteBoards.ts BALANCE_DERIVED_SCALARS' },
    ],
    currentBehaviour:
      'Conforms since 2026-10-03. On the live 36-row epoch bba0a133 the stored wins agreed with the live combat count on '
      + '5 rows and the stored tier series covered exactly 1 to the final wave on 4; read through the new source picker, '
      + 'both are 36 of 36. Quests and runes on rows uploaded before the fix stay replay-derived (no live source exists '
      + 'for them) and are flagged; regimes on those rows are inferred.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/reportSources.test.ts', 'packages/ui/src/balanceFetch.test.ts'], lastVerifiedAt: '2026-10-03' },
  },
  {
    id: 'R-TELEMETRY-RANK-01',
    title: 'Every rated game in telemetry records the rank the player started it at, beside the matchmaking regime',
    statement:
      'Each uploaded RATED lobby game records, in its public telemetry, the medal, division, points and rating the player '
      + 'held when the game started (the rank pinned on the run at creation, so a rank change mid-game, Save & Quit or a '
      + 'cloud resume never moves it), next to the matchmaking regime stamp (band table and strength formula). Practice, '
      + 'the tutorial, the Gauntlet, sandboxes and unrated tables never carry it. A row without it reads as an UNKNOWN '
      + 'rank, never as any particular medal, and every reader degrades instead of failing. The newcomer top-4 rate is '
      + 'measured from these rows: rated games started in Bronze, developers excluded, with an interval and a sample size; '
      + 'older rows read as Bronze only from the Bronze matchmaking band they asked for, labelled approximate.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner decision 2026-10-06 (the newcomer top-4 target, about 40% in Bronze)', quote: "Start recording each player's rank in game telemetry, so we can measure real newcomers' top-4 rate" },
      { kind: 'code', ref: 'packages/sim/src/rankAtStart.ts (rankAtStartOf, parseRankAtStart, rankAtStartForTelemetry); packages/sim/src/state.ts RunState.rankAtStart; packages/ui/src/goldClock.ts pinMedalAtStart (one pin with medalAtStart); packages/ui/src/store.ts the lobby telemetry upload (derived.rankAtStart beside derived.regime); packages/ui/src/remoteBoards.ts BALANCE_DERIVED_SCALARS; packages/sim/src/playerReport.ts ExportedRun.rankAtStart; packages/tools/src/newcomer (npm run newcomer:rate, DEVELOPER_AUTHORS)' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-06 for new uploads. Every row uploaded before it has no rank stamp: on 2026-10-06 the live '
      + 'table held 193 rows, none stamped, of which 26 were rated non-developer games (4 readable as Bronze from their '
      + 'band, 22 unknown; developers = LazerLemon, Orangez, LEMON). No backend change: the stamp rides inside the '
      + 'existing derived jsonb.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/telemetryRankAtStart.test.ts', 'packages/ui/src/balanceFetch.test.ts', 'packages/tools/src/newcomer/newcomerRate.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-TELEMETRY-ANCIENT-01',
    title: 'Every ladder game with Ancients records the three Ancients it was offered, the turn, and the pick',
    statement:
      'Each uploaded ladder game played with Ancients on records, inside its telemetry, the three Ancients its awakening '
      + 'offer showed (in offer order), the turn the offer opened, and the Ancient picked with the hero whose pairing it was. '
      + 'A game that never filled the meter records Ancients on and no offer. A row uploaded before the offer was recorded '
      + 'has its offer rebuilt from the run seed and pick turn (the offer is seeded) and is labelled rebuilt; a row with '
      + 'neither reads as no Ancient data, never as a choice. The Balance Report compares each Ancient and each hero x '
      + 'Ancient pairing picked against offered and picked another, within the same round band of the offer, with the '
      + 'standard evidence labels.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-19 (Balance Report lost in the party-home UI change)', quote: 'add ancient data capture' },
      { kind: 'code', ref: 'packages/sim/src/runTelemetry.ts (TelemetryLog.ancientOffer, recordTelemetryAction, ancientTelemetryOf); packages/sim/src/ancients.ts ancientOfferFor; packages/ui/src/store.ts the lobby telemetry upload (derived); packages/ui/src/remoteBoards.ts BALANCE_ANCIENT_SCALARS + parseAncientScalars; packages/sim/src/reportOutliers.ts (ancientFactsOf, ancientReach, ancientOutliers)' },
    ],
    currentBehaviour:
      'Conforms for uploads from this change. No backend change: the offer, its turn and the seed ride inside the existing '
      + 'derived jsonb and are read as JSON paths. Rows from 2026-11-16 to this change carry the pick (and the seed inside '
      + 'derived), so their offers are rebuilt.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/reportOutliers.test.ts', 'packages/ui/src/balanceFetch.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: 'R-TELEMETRY-OFFERS-01',
    title: 'Telemetry counts every offer, buy and sale per event, and the Balance Report reads rates the same way in every category',
    statement:
      'Each uploaded ladder game records card offers and buys PER EVENT (every Shop sighting, every Discover option, every '
      + 'buy and Discover pick; a card bought, sold and bought again counts twice), every SALE with its wave, how many '
      + 'distinct Runeforge and quest offers showed each rune and quest (a re-roll is a new offer), and the hero the picker '
      + 'showed that the player re-rolled away. Final-board presence is never used as "bought". The Balance Report shows, '
      + 'for every category (minions, spells, heroes, runes, quests, Ancients, hero x Ancient), the same columns: Offered '
      + '(runs), Shown (times), Bought / Chosen / Picked (times), Take rate per offer, and the finish comparison; the finish '
      + 'comparison stays one decision per run. A placement difference is always written as places better or worse (better '
      + '= closer to 1st), never as a bare signed number, and reads "no clear difference" when its 95% interval crosses '
      + 'zero or the evidence is thin. Pick-rate outliers compare each item with its peer group (same Shop tier, same forge, '
      + 'same quest tier, all heroes, all Ancients, the pairings of the same hero) pooled without the item, from 20 offers.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner asks 2026-11-19 on PR #2809', quote: 'Minions etc should be counting times bought and not just times it shows on a board because cycling cards is common' },
      { kind: 'code', ref: 'packages/sim/src/runTelemetry.ts (TelemetryLog.sellEvents / runeOfferTimes / questOfferTimes, offerTelemetryOf); packages/ui/src/remoteBoards.ts parseAncientScalars; packages/sim/src/reportOutliers.ts (OutlierItem shown / takenEvents / takeRate, rateRows, rankRates); packages/ui/src/balance/BalanceOverview.tsx; packages/ui/src/BalancePanel.tsx placeWords / clearHeat' },
    ],
    currentBehaviour:
      'Conforms for uploads from this change. Sells, per-offer rune and quest counts and the re-rolled hero ride inside the '
      + 'existing derived jsonb (no SQL). Older rows: card offers and buys were already per event; sells read from the derived '
      + 'acquisitions where the payload is loaded; rune and quest offers count one per offered run (a lower bound).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/reportOutliers.test.ts', 'packages/ui/src/balanceFetch.test.ts'], lastVerifiedAt: '2026-11-19' },
  },
  {
    id: 'R-GAME-RANK-01',
    title: 'Every finished ranked game shows the rank it was played at, from a stored division, never a guessed one',
    statement:
      'The shared game views (Recent Games and the Career Match History: the list rows and the selected game card) show '
      + 'the medal division the player held when a RATED game was played: the medal crest plus "Platinum III" beside the '
      + 'record in the card header, and a mini crest plus a short label ("Plat III") in its list row. It comes only from a '
      + 'stored division: a Career row reads the position settle_rank settled the game from (run_history entry.rank.before, '
      + 'stamped by the server since medals, 2026-09-20); a Recent Games row (any player) reads the rank pinned when the '
      + 'lobby started (run_telemetry derived.rankAtStart, R-TELEMETRY-RANK-01, uploads from 2026-10-06). It is never '
      + 'derived from a bare rating (100 x division + points was ambiguous at the old promotion gate; under the MMR ladder of 2026-11-28 it no longer is, but the stored division stays the source). A row without a stored '
      + 'division (an older game, a stamp that missed, a medal-only stamp) shows no rank, and Practice, Versus and unrated '
      + 'tables never show one.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-17 (screenshot of Recent Games, list + detail)', quote: 'i want to show the rank that the game was in in this page, so it should say Plat 3 or w/e' },
      { kind: 'code', ref: 'packages/ui/src/gameRankData.ts (careerGameRankOf, telemetryGameRankOf, shortRankLabel); packages/ui/src/gameRank.tsx (GameRank); packages/ui/src/GameSplit.tsx (GameListItem.rank); packages/ui/src/GameCard.tsx (rank slot); packages/ui/src/careerData.ts CareerRun.rank; packages/ui/src/remoteBoards.ts (CAREER_LIGHT_SELECT rank_before, RECENT_GAMES selects rank_at_start, RecentGameRow.rank); Career.tsx + RecentGames.tsx' },
    ],
    currentBehaviour:
      'PARTIAL since the party home (2026-11-05): the rank shows on the open game, not on the list rows, which are two plain lines. '
      + 'Conforms from 2026-10-17. No backend change: both sources already existed. On the live feed 98 of the newest 100 '
      + 'Recent Games rows carried a division; a Career row shows one wherever the server stamped entry.rank. Lobby seats '
      + 'of other players carry no rank in the recorded match details, so the lobby tiles show none.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/gameRank.test.tsx'], lastVerifiedAt: '2026-10-17' },
  },
  {
    id: 'R-NEXTCOMBAT-01',
    title: 'A next-combat spell spends on the round it was cast for, and only that round',
    statement:
      'A board snapshot\'s armed next-combat spells (its banks: Weaken, Fleeting Vigor, Rallying Offensive, Marked '
      + 'Target, Open the Gates, the banked keywords, Decoy Sigil, Summoning Bulwark, Solid Ground, Containment Rune, '
      + 'Stolen Initiative; and its one-combat marks: Bloodlust, Parting Cry, Closed Casket) apply ONLY in the fight for '
      + 'the round they were cast for, which is the snapshot\'s own wave. The same board served in a LATER round (a '
      + 'recorded seat serving its final board past its own end, a seat whose recording skipped a round, an eliminated '
      + 'seat\'s ghost) fights without them. A fight never spends them on the shared snapshot: each fight works on its '
      + 'own copy, so the deferred odds probe and every later fight see the banks exactly as armed. On the player\'s '
      + 'own run the banks stay armed through the fight and are spent when it settles.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Next-combat spell audit, 2026-10-07 (Problem B: simulate spent one-shot banks on the shared snapshot)', quote: 'this is probably okay as long as they are spent on the turn the player played them' },
      { kind: 'owner-chat', ref: 'lobby-stale-final-boards ruling, 2026-09-17 (recorded seats keep serving their final board past their own end)', quote: 'nah keep it as is' },
      { kind: 'code', ref: 'packages/sim/src/boardSide.ts snapshotBanksLive / sideFromSnapshot(fightRound) / seatCombatSide; packages/core/src/combat/bankedOpeners.ts stripNextCombatBanks, stripNextCombatMarks; packages/core/src/combat/simulate.ts (per-fight questMods copy)' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-07. Before, `sideFromSnapshot` shared the snapshot\'s `questMods` object and `simulate` '
      + 'spent Stolen Initiative, Containment and Solid Ground on it in place, and a stale final board or a ghost '
      + 're-cast every bank it had. Non-lobby pool boards (no round to compare) still apply their banks, as before.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/nextCombatSpells.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-FLORIDA-01',
    title: 'Flo Rida permanently improves: its per-Beast step never resets between rounds',
    statement:
      'Flo Rida reads "When you summon a Beast, give it +5/+5 and permanently improve this." Every Beast summoned while '
      + 'this copy is on the board raises the grant by +5/+5 for the rest of the run (5, 10, 15, ...), whichever phase the '
      + 'summon happens in: a Shop or End-of-Turn summon improves the board card directly, and a combat summon is carried '
      + 'back to the board card when the fight settles. Nothing resets it at the start of a round or a combat. The '
      + '+X/+X given to the summoned Beast stays a normal permanent buff, exactly as before. Gilded doubles the grant and the '
      + 'earned step at read time, and a triple keeps the two highest improvements among the copies (the universal summonBonus rule). '
      + 'Gilding an EXISTING copy in place (Indy, Golden Touch, a Shop gild) never doubles growth already earned: the base '
      + 'doubles and only future growth runs at the golden rate (Flo Rida and Beardsley join GOLD_SCALED_ACCRUAL_CARDS). '
      + 'A Flo Rida or Beardsley that Rises in combat comes back with its count at 0, since it is not the same minion, and '
      + 'its growth after the Rise counts from 0 for the rest of THAT fight. The risen copy is combat only: the board card '
      + 'keeps the count of the original copy (its pre-fight count plus what it earned before it died), never the reset '
      + 'or regrown count of the risen body (R-RISE-06, which supersedes the 2026-10-08 "board card keeps what the risen body ends with").',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-08 (Flo Rida text)', quote: 'flo rida should add the word permanently to its text so it does not reset per round' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-08 (PR #1984, in-place gild of Flo Rida / Beardsley)', quote: 'yes fix' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-08 (PR #1984, Flo Rida / Beardsley and Rise)', quote: 'rise = reset its number since its not the same minion per se' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/beasts.ts b2_florida; packages/sim/src/recruit.ts onSummonTribeBuffFlat (shop half); packages/core/src/effects/factories.ts onSummonTribeBuffFlat (combat half); packages/core/src/combat/simulate.ts carryBacksFor summonBonus; packages/sim/src/reducer.ts settleCombat playerSummonBonus; packages/sim/src/recruit.ts GOLD_SCALED_ACCRUAL_CARDS + gildMinion; packages/core/src/combat/simulate.ts riseCarry (R-RISE-06)' },
    ],
    currentBehaviour:
      'PARTLY SUPERSEDED 2026-11-29 by R-CARDNOTES-1129-01: the grant is now +3/+4, improving by +3/+4. Conforms from 2026-10-08. The engine already persisted the improve (per-instance summonBonus, carried back from '
      + 'combat); the printed text gained the word "permanently". Two fixes landed with it: an in-place gild used to double '
      + 'earned growth, and a risen body that saw no Beast afterwards carried back nothing, so the board card kept its '
      + 'pre-combat count (the carry-back now includes every risen body, for every summonBonus card). AMENDED 2026-10-12 '
      + '(R-RISE-06): that carry-back of the reset count of the risen body wiped earned stacks off the Shop card (owner '
      + 'report: a Kennelmaster lost all its stacks); a risen body now reports the values of the original copy, frozen at the Rise.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/floRidaPermanent1008.test.ts', 'packages/ui/src/floRidaPermanentText.test.ts'], lastVerifiedAt: '2026-10-12' },
  },
  {
    id: 'R-RISE-06',
    title: 'A combat Rise is a combat-only fresh copy: the Shop card keeps the stacks of the original copy',
    statement:
      'A minion that Rises in combat returns as a fresh copy at its printed values (R-RISE-01): its per-instance stacks '
      + '(an Improve count, the Sergey Echo grant, an End-of-Turn or sell accrual, its Avenge progress) restart for the rest '
      + 'of that fight, and its combat card text prints the reset value. That fresh copy is COMBAT ONLY. Back in the Shop '
      + 'the board card is still the original copy with all its stacks: it keeps what the original body had when it died '
      + '(its pre-fight stacks plus anything that body earned in that fight before dying). Nothing the risen copy earns '
      + 'or resets after the Rise reaches the board card, on every per-instance carry-back: the summon Improve count '
      + '(Kennelmaster, Flo Rida, Beardsley, Pack Leader...), the Sergey grant, a spell tally (Guel, Spirit Pup), '
      + 'the Tara ascend tally, permanent and Engraved stat gains, and a copied Echo (Gravetwin). Two exceptions: the '
      + '"+2/+2 permanently" of Second Wind is about the Rise itself, so it still reaches the board card (R-SET3RUNE-08); '
      + 'and a Pummel tally is LIFETIME and kept through a Rise by R-PUMMEL-01, so the hits of the risen body still count. '
      + 'The same single carry-back path serves the enemy seat, so lobby snapshots match. A Rebirth is NOT a fresh copy (it '
      + 'returns the full body with every counter) and is unchanged; a Shop-phase Rise is out of scope here.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-12 (gilded Kennelmaster with a granted Rise)', quote: 'my kennelmaster just lost all of its stacks of the attack buff and i have no idea why' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-12 (Rise and per-instance stacks)', quote: "a minion rising in combat would rise with the reset values, yes, but then back in shop phase it's still the original copy w/ the stack values from before. basically think of it like... rise rises a 'fresh copy' of something, but that is a combat only thing. the recruit phase would still have the original copy with all its stacks." },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts riseCarry (snapshot at the Rise) + carryBacksFor view() + runeRiseRunes (Second Wind) + grantCopiedEcho; packages/ui/src/useCombatReplay.ts computeFrame reborn reset' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-12. Before, the Rise reset the fields of the body and carryBacksFor reported the values of '
      + 'the risen body (0 included for summonBonus), so the Shop card lost its stacks; the combat replay also kept '
      + 'printing the summonBonus of the original on the risen body.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/riseKeepsBoardStacks1012.test.ts', 'packages/sim/src/floRidaPermanent1008.test.ts', 'packages/ui/src/riseKeepsBoardStacksText.test.ts'], lastVerifiedAt: '2026-10-12' },
  },
  {
    id: 'R-MATCH-LENGTH-01',
    title: 'A match length counts only the time the player was actually in the game',
    statement:
      'Every "Length" a finished game prints (Recent Games, its Practice tab, the Career Match History and Practice tabs, '
      + 'and the APM derived from it) is ACTIVE play time: it counts only while the app is visible and focused AND a '
      + 'started, unfinished run is on screen (not the title, menus, hero picker or a replay). No single step between two '
      + 'samples counts for more than 60 seconds, so a machine that sleeps or suspends with the game open adds at most a '
      + 'minute. Time the app is closed never counts: the running total rides in the save and a Continue resumes it '
      + 'paused. The total is frozen when the run ends and stored on the history entry (entry.activeMs), the replay '
      + '(replay.v2.activeMs) and the practice row (duration_ms). A game recorded before this existed has only the '
      + 'recording\'s wall-clock span: it is shown as-is up to 35 minutes, and a longer one prints "35+ min" (never a '
      + 'number past the cap, so no APM is derived from it). The cap is for those old records ONLY: a game with recorded '
      + 'active time always prints its real length, however long. The clock is presentation only and never touches run state, simulation or replay playback.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug 2026-10-09 (a Recent Games row read LENGTH 246 min for a 16-round game)', quote: 'it should only count time while a player is actually in a game' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-09 (legacy lengths)', quote: 'lets just default any games over 35 minutes to 35+ historically' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-09 (new games stay exact)', quote: 'rounds over 35 minutes should show their actual time' },
      { kind: 'code', ref: 'packages/ui/src/activePlayClock.ts (createActivePlayClock, matchLength, lengthText); packages/ui/src/store.ts (activePlay: reset in beginReplayCapture, restore from the save, activePlayLive + heartbeat/visibility/focus sampling, freeze at run end into uploadRunHistory / assembleReplayV2 / practiceGameOf); packages/ui/src/careerData.ts + remoteBoards.ts (every Length read through matchLength); Career.tsx + RecentGames.tsx (runLengthText with lengthOverCap)' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-10-09: the length was the replay frame clock\'s span, which adds the real time between two '
      + 'actions with no ceiling, so a shop left open in a background tab for hours (the turn clock waits for 10 Gold '
      + 'spent) became hours of "game". The replay frame clock itself is unchanged (replay pacing is a separate contract).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/activePlayClock.test.ts', 'packages/ui/src/activePlaySave.test.ts', 'packages/ui/src/careerData.test.ts', 'packages/ui/src/practiceGames.test.ts', 'packages/ui/src/ladderPages.test.tsx'],
      lastVerifiedAt: '2026-10-09',
    },
  },
  {
    id: 'R-BUFF-PHASE-01',
    title: 'A triggered buff is combat-only when it fires in combat, permanent when it fires in the Shop; Engraved carries combat gains back',
    statement:
      'The permanence of a triggered stat buff follows the PHASE its trigger fires in, not a per-card setting. Fired '
      + 'during combat, the gain lasts that fight only and is gone at settle, except on an Engraved minion, which carries '
      + 'it back to the run board like every combat gain. Fired in the recruit phase (the Shop, End of Turn), the gain is '
      + 'permanent. A card whose text says "permanently" or "this combat" overrides the default. First applied to Ruinous '
      + 'Lord: a Demon hit in combat pays your Demons for that fight; a Demon dealing damage in the Shop (a Shop-fired Fel '
      + 'Spikes Echo) pays your board Demons for good.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-10 (on Rad Rachel / Ruinous Lord)', quote: 'it is combat only if triggered in combat, if a minion is engraved, they obviously carry it back, and if the effect is triggered in recruit phase, it would be permanent.' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts onFriendlyDemonDamageBuffTribe (ctx.buff, no permaGain); packages/core/src/combat/simulate.ts ctx.buff (Engraved permaGain); packages/sim/src/recruit.ts RECRUIT_FACTORIES.onFriendlyDemonDamageBuffTribe (addBuff) + fireShopDemonDealtDamage + shopSprayExceptTribe' },
    ],
    contentIds: ['dm_ruinouslord', 'dm_radrachel'],
    currentBehaviour: 'Conforms as of 2026-10-11 for Ruinous Lord and Rad Rachel (combat, Engraved and Shop cases each tested for both).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ruinousRune1010.test.ts', 'packages/sim/src/radRachel.test.ts'], lastVerifiedAt: '2026-10-11' },
  },
  {
    id: 'R-WHISPER-02',
    title: 'A Whisper buff lasts through that turn and its combat, then comes off at the next Start of Turn; Engraved does not keep it',
    statement:
      'The stats a Whisper gives are TEMPORARY unless a card says otherwise: applied in the Shop, kept for the rest of the '
      + 'turn and through that turn\'s combat, and removed at the start of the next turn (stats and their inspect-ledger '
      + 'share both come off; Attack never below 0, Health never below 1). Engraved does not keep them, because Engraved '
      + 'keeps stats gained IN combat only. The grant is recorded per body (`whisperBuffs`) so a future card can make a '
      + 'Whisper\'s stats permanent by clearing that record (`keepWhisperBuffs`); no card does yet.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner handoff 2026-10-13 (Set 4 placeholder, Whisper buffs)', quote: 'Whisper buffs are NOT permanent unless stated: applied in recruit, kept through that turn\'s combat, removed at the start of the next turn. Engraved does NOT keep them (Engraved only keeps stats gained IN combat).' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyWhisperBuff; packages/sim/src/whisper.ts expireWhisperBuffs / keepWhisperBuffs / mergeWhisperBuffs; packages/sim/src/reducer.ts advanceCombat (the strip before the turn reads the board)' },
    ],
    contentIds: ['w4_tome', 'w4_runebind'],
    currentBehaviour: 'Conforms as of 2026-10-13. A triple keeps the kept copies\' marks, so the golden sheds them too.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set4.test.ts'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-LEDGER-SHOP-DAMAGE-01',
    title: 'Permanent Shop damage is its own row in the buff ledger, so the breakdown adds up to the stats shown',
    statement:
      'Damage your own minions take in the Shop (a Shop-fired Fel Spikes Echo or Gasket Rally spraying your non-Demons, '
      + 'a Shop damage-all, a Set 4 wound) is permanent, so the inspect buff ledger records it as a negative row labelled '
      + '"<source> (damage)", one count per hit. Printed stats plus every ledger row equal the stats the card shows. A '
      + 'damage row is not a buff stack: Celestial Crucible and the build-tag buff tally skip it, and no gain mirror '
      + '(Soulbind, Xerox, Shared Spoils) sees it.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-22 (Uron, Gilded, BUFFS "Rad Rachel x401 +1604/+802" over 16 Health)', quote: 'why did the HP bug out here?' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (should Shop damage to your own minions stay permanent?)', quote: 'Shop damage -> yes it should.' },
      { kind: 'code', ref: 'packages/sim/src/state.ts recordShopDamage / isShopDamageRow; packages/sim/src/recruit.ts shopSprayExceptTribe + shopArena damageAll / woundAll; packages/ui/src/Inspect.tsx signed ledger amounts' },
    ],
    contentIds: ['dm_felspikes', 'dm_gasket', 'dm_radrachel'],
    currentBehaviour: 'Conforms as of 2026-10-22. Before it, Shop damage lowered Health correctly but was missing from the ledger, so a non-Demon beside Rad Rachel showed +802 Health buffs over a Health that had not moved.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopDamageLedger.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-MATCH-MINION-SIZE-01',
    title: 'The selected game board and lobby minis in Match History and Recent Games grow with the window',
    statement:
      'The selected game card (Career Match History and Recent Games) shows its board at ONE card size for both pages, '
      + 'derived from the layout viewport: the width the narrower host (the Career centre column) gives seven cards and '
      + 'their pill gaps, capped at 200px and by the window height so the Career still fits without scrolling. It is '
      + 'about 100px at 1920 x 1080 (the width there allows no more) and grows on larger windows (about 177px at '
      + '2560 x 1440), never a fixed 100px card in a huge panel. The host width still bounds it (a phone). The lobby '
      + 'seat tiles mini board portraits fill their tile up to 72px (was 40px). Display only.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-23 (screenshot of Career Match History detail + lobby, ~2000px wide)', quote: 'minion sizes are really small here and in recent games. can you fix that?' },
      { kind: 'code', ref: 'packages/ui/src/styles.css (.gc.gc-detail .gc-board .cv2-team.cv2-team --tw; .lp-mini-m max-width)' },
    ],
    currentBehaviour: 'Conforms from 2026-10-23.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/matchHistoryMinionSize.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-ENGRAVE-04',
    title: 'The Engraved keyword reads "Keeps all stats and effects gained during combat."',
    statement:
      'The Engraved keyword tooltip (glossary) reads exactly "Keeps all stats and effects gained during combat." The mechanic '
      + 'behind it is R-ENGRAVE-02 (stats, even if it died) and R-ENGRAVE-03 (the combat keywords it gains). "Effects" in the '
      + 'wording means those keywords: a triggered ability grafted onto the body mid-fight is not carried back (a combat '
      + 'graft never reaches the run card), and neither are Engraved itself or the trigger labels.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner balance 2026-10-24 (Engraved wording)', quote: 'change engraved keyword to say Keeps all stats and effects gained during combat.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-24 (keep keywords-only behaviour)', quote: "how it works now, idk what 'abilities added' even means" },
      { kind: 'code', ref: 'packages/ui/src/keywordGlossary.ts engraved def; packages/core/src/types.ts ENGRAVE_KEEPS_KEYWORDS' },
    ],
    currentBehaviour: 'Conforms from 2026-10-24 (was "Keeps all stats gained during combat."). Owner confirmed 2026-10-24: keep the current behaviour (stats + combat keywords; grafted triggers are not kept).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/engravedWording1024.test.ts'], lastVerifiedAt: '2026-10-24' },
  },
  {
    id: 'R-RISE-07',
    title: 'A combat Rise copy has no Rubies played on it (and no banked Imp stats)',
    statement:
      'A minion that Rises in combat is a fresh copy (R-RISE-06), so it returns with NO Rubies played on it: neither the '
      + 'Shop Rubies of the original nor the Rubies played on the original earlier that fight count as "this minion\'s '
      + 'Rubies" for the risen copy. A Risen Gem Carver summons a plain 1/1 Golem (two when Gilded); Ruby Shrapnel, Rune of the '
      + 'Gem Golem and Porkbelly read the same zero. Rubies played on the risen copy after it returns count as usual. The '
      + 'Shop card keeps its Rubies (R-RISE-06). Rune of the Gem Crypt is the exception: its kept Rubies are still the '
      + 'Rubies of the risen copy (R-SET3RUNE-31). The same fresh-copy rule empties a risen Ashen Heir\'s bank of Imp '
      + 'stats. Unchanged on purpose: Rebirth (a full body), the lifetime Pummel tally (R-PUMMEL-01), per-turn latches '
      + '(R-RETURN-RESET-01) and Crypt Drake\'s attack cadence. Both combat sides share the one Rise path.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-26 (Gem Carver with Rise, four 2939/2939 Golems)', quote: 'the gem carver had rise and when the risen copy died it summoned full-ruby buffed golems. the golems summoned should have been 1/1\'s since the risen copy had 0 rubies played on it.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts the Rise body (buffs replaced without the Ruby entry, rubyGain + impBank cleared; gemCryptRuby re-seeds rubyGain)' },
    ],
    currentBehaviour:
      'Conforms from 2026-10-26. Before, the combat Rise reset the stats but left the carried Shop "Ruby" buff entry and '
      + 'this fight\'s `rubyGain` on the body, so every Ruby read on the risen copy still saw the original\'s Rubies.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/riseFreshRubies1026.test.ts'], lastVerifiedAt: '2026-10-26' },
  },
  {
    id: 'R-EGRESS-01',
    title: 'The login startup work runs once per account change, never per auth event',
    statement:
      'The work a newly signed-in account needs (the progression probe, guides, the upload / rank / bug-report flushes, the '
      + 'Gauntlet read, cloud saves, the profile pull and the handle claim) runs when the account actually changes: a '
      + 'different user id, the anonymous to email upgrade, a new email, or a sign-out. A token refresh, an INITIAL_SESSION '
      + 'repeat or a tab refocus that reports the same account does nothing. The handle claim writes the profile only when '
      + 'the name, tag or email differs from what is already there.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (Supabase cleanup, P1.1)', quote: "scope out a massive supabase clean up so that we're running really cleanly across the board." },
      { kind: 'code', ref: 'packages/ui/src/identityGate.ts createAccountStartupGate; packages/ui/src/store.ts initAccounts / runAccountStartup; remoteBoards.ts claimHandle' },
    ],
    currentBehaviour: 'Conforms from 2026-10-28. Before, every onAuthStateChange fire re-ran the whole fan-out (~87,000 progression probes and 5,551 profile UPDATEs for 58 profiles in 16 days).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/identityGate.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-SEC-ANON-PURGE-01',
    title: 'Only empty, idle guest accounts are ever purged',
    statement:
      'A guest (anonymous) account may be deleted only when it owns nothing anywhere (no row in any table points at it, '
      + 'its id appears in no stored file and no game record), it has never started an email sign-in, and it has not '
      + 'been used for at least 30 days (never less than 7). Email accounts and anyone with any data are never touched. '
      + 'The purge is a manual, logged, batched operation the lead runs after a dry-run report.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-28 on the Supabase cleanup (docs/design/2026-10-28-supabase-cleanup.md, question 4)', quote: 'yes, purge empty ones' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-07-anon-user-purge.sql (maint.anon_purge_report / _candidates / _batch, maint.anon_purge_log)' },
    ],
    currentBehaviour: 'Tools only until the lead applies the file and runs the batches. Dry run on production 2026-10-28: 2,534 auth users, 5 never touched, 236 guests owning data kept, 1,292 empty guests active in the last 30 days kept, 1,001 candidates.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/anonPurge.db.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-EGRESS-03',
    title: 'Career reads match details only for the game the player opens',
    statement:
      'Opening a Career reads the light run rows (the trends, tiles and Heroes tab) and, for the newest Match History '
      + 'rows, only their final board (board:entry->board: the list portrait skins and the MMR tip board). The whole entry '
      + '(the match details with the board of every seat) is read for the one game shown in the detail panel, once per game per '
      + 'page. The older games of a hero filter read their boards in one batch. Until a game is read in full its lobby slot '
      + 'stays empty; it never says the details are missing.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (Supabase cleanup, P1.3)', quote: "scope out a massive supabase clean up so that we're running really cleanly across the board." },
      { kind: 'code', ref: 'packages/ui/src/remoteBoards.ts fetchMyRuns (CAREER_BOARD_SELECT) + fetchRunBoards + fetchRunDetails; Career.tsx openRun effect; careerData.ts withRunDetails' },
    ],
    currentBehaviour: 'Conforms from 2026-10-28. Before, every Career open read the full entry of the newest 50 runs (~12.7 KB each on prod, ~2 GB in 16 days).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/careerFetch.test.ts', 'packages/ui/src/Career.test.tsx', 'packages/ui/src/careerData.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-LOBBY-POOL-JOB-01',
    title: 'A board upload never runs the opponent-pool refresh; a once-a-minute job does, with the same result',
    statement:
      "Uploading a run's boards is a plain insert that only queues the run for the pool. A server job, every minute, "
      + "rebuilds the queued runs' pool rows and their strength exactly as the upload used to (same order, same full or "
      + 'partial strength refresh rule), so the runs, ids and strengths the opponent pool serves are unchanged; they '
      + 'arrive in the pool at most one minute later. A failed refresh keeps the runs queued and is logged, never only '
      + 'warned. The strength histograms are served from tables the same job rebuilds, and the pool sample never spills '
      + 'to disk (work_mem 16 MB).',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (Supabase cleanup scope)', quote: "scope out a massive supabase clean up so that we're running really cleanly across the board" },
      { kind: 'owner-chat', ref: 'Owner bar 2026-10-17 (serving integrity)', quote: 'we need to make sure snapshots are served on the right turns, this is a core mechanic of our game... we need the game serving integrity to be literally perfect' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-07-pool-refresh-off-upload.sql (pool_dirty, pool_dirty_after_boards, pool_refresh_dirty, board_strength_hist / run_strength_hist, pool-refresh cron); docs/design/2026-10-28-supabase-cleanup.md sections 3.2 + 4.2' },
    ],
    currentBehaviour:
      'Conforms once the migration is applied. Before, the boards insert ran the pool rebuild and a strength refresh '
      + '(a FULL one for every new run) inside the upload: 1.35 s mean, 7.7 s max against the 8 s timeout, and both '
      + 'triggers swallowed their errors as warnings.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/lobby/poolRefreshJob.db.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-EGRESS-04',
    title: 'board_results is archived: no launch or runtime read',
    statement:
      'The retired per-board fight ledger (board_results) is never read by the game: not at boot, not between runs, not '
      + 'by any screen. Nothing feeds the course-mode win-rate weighting any more, so that pick sits at its neutral prior '
      + '(no live mode fights it, R-LEDGER-01). The table is exported read-only by scripts/supabase/export-board-results.mjs '
      + 'and dropped in a later phase.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-28 (Supabase cleanup P1.4, board_results)', quote: 'archive and stop reading it' },
      { kind: 'code', ref: 'packages/ui/src/remoteBoards.ts (fetchAndRegisterBoardRecords, fetchBoardStats, fetchPlayerRoundBoards removed); store.ts startup' },
    ],
    currentBehaviour: 'Conforms from 2026-10-28. Before, every boot and run end read up to 8,000 rows (~250 KB cold; 16,458 seq scans in 16 days, no index on created_at).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/boardResultsArchived.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-REPLAY-STORAGE-01',
    title: 'Every replay stays watchable when replays move to Storage',
    statement:
      'A finished game\'s replay is kept for good. New games store it in the private replays bucket (any signed-in '
      + 'player can watch it, as before; nobody without a session can) and the game row keeps a pointer plus the facts '
      + 'the lists show. Older replays stay in the row until they are copied, verified byte for byte and cleared by the '
      + 'lead. Every Watch path (Recent Games, Career, a player\'s latest game, Live replay) plays a replay from either '
      + 'place, and the lists show the same facts for both.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-28 on the Supabase cleanup (docs/design/2026-10-28-supabase-cleanup.md, question 3)', quote: 'move to cheap storage, keep all' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-07-replays-storage.sql; packages/ui/src/replayStorage.ts; remoteBoards.ts runOutbox send + withStoredReplay / v2OfRow / fetchReplayPayload / fetchLatestReplayForUser / fetchReplayForSeed; liveReplay.ts; packages/tools/src/replays (npm run replays:backfill)' },
    ],
    currentBehaviour: 'Client conforms from this PR once the migration is applied (before it, every write and read falls back to the row). Production 2026-10-28: 409 replays inline, 385 MB as text (121 MB stored); none moved yet.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/replayStorage.db.test.ts', 'packages/ui/src/replayStorage.test.ts', 'packages/ui/src/replayStorageOutbox.test.ts', 'packages/tools/src/replays/backfill.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-SEC-WRITES-01',
    title: 'Players write only their own rows, and only where a policy says so',
    statement:
      'Without a session nobody can write a snapshot board (the old anonymous boards insert is closed), and a signed-in '
      + 'player (a guest included) writes boards, Career, telemetry, fights, victories, practice games and perf runs only '
      + 'as themselves. The client roles hold a write privilege on a table only where a row policy allows that write; '
      + 'everything else (crates, progression, ratings, Versus) is written only by the server functions. No client role '
      + 'may TRUNCATE, TRIGGER or REFERENCE any table.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (docs/design/2026-10-28-supabase-cleanup.md, Phase 3)', quote: 'scope out a massive supabase clean up so that we\'re running really cleanly across the board' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-07-security-writes.sql (drops boards "anon insert"; revokes writes no policy allows; TRUNCATE/REFERENCES/TRIGGER/MAINTAIN everywhere and in the defaults)' },
    ],
    currentBehaviour: 'Conforms once the lead applies 2026-11-07-security-writes.sql. Before: anyone with the public key could insert boards for any user (zero such inserts measured 2026-10-12..28), and RLS alone stood between the client roles and every table.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/securityGrants.db.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-SEC-READS-01',
    title: 'The large shared tables answer a session only',
    statement:
      'Snapshot boards, the opponent pool, telemetry and replays, practice games, victories, the fight ledger and the '
      + 'board records (and the pool and strength calls) are readable by any signed-in session, an anonymous guest '
      + 'included, but not by the bare public key. Reads the game makes at boot wait for its sign-in (at most 6 s, once '
      + 'per load) instead of racing it. Small public reads (profiles, cosmetics, catalogs, guides, Live Games) are '
      + 'unchanged.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-28 (docs/design/2026-10-28-supabase-cleanup.md S2)', quote: 'scope out a massive supabase clean up so that we\'re running really cleanly across the board' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-09-security-reads-need-session.sql; packages/ui/src/remoteBoards.ts sessionReady / sessionClient; packages/ui/src/identity.ts identitySettled; packages/tools/src/supabaseReadKey.ts' },
    ],
    currentBehaviour: 'Client half conforms from this PR. Server half waits: the lead applies 2026-11-09-security-reads-need-session.sql one release after the client ships (older builds then retry their first boot reads once signed in).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/securityGrants.db.test.ts', 'packages/ui/src/sessionFirstReads.test.ts'], lastVerifiedAt: '2026-10-28' },
  },
  {
    id: 'R-MATCH-BUFFS-01',
    title: 'A Match History board keeps each card\'s buff breakdown, biggest first',
    statement:
      'Right-click Inspect on a card in a stored Match History board shows the same Buffs list the game shows in a '
      + 'run: where the card\'s stats came from. The list is ordered biggest buff first, so if it is cut the player '
      + 'still sees the buffs that matter most. A card keeps at most five rows: past that, the four biggest stay and '
      + 'the rest are grouped into one "N more" row carrying their combined stats, so the list still adds up. When '
      + 'the saved record runs out of room, other players\' breakdowns go first, then card text, then your own '
      + 'breakdown. A record saved before this shows no Buffs list.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-31 (Match History inspect)', quote: 'in these out of game views, you can see their stats, but not the individual buffs when inspecting. is it possible to see that breakdown with inspect otuside of game?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-31 (Match History inspect)', quote: 'we should probably order the buffs from largest to smallest, so when they do get cut off with a "more", the player sees the most relevant buffs' },
      { kind: 'code', ref: 'packages/sim/src/lobby/matchDetails.ts (compactBuffs, compactMinion, parseBuffs, the size ladder in buildMatchDetails); packages/ui/src/Inspect.tsx (the MORE_BUFFS_SOURCE row)' },
    ],
    currentBehaviour:
      'Conforms from this PR (2026-10-31). Before it, compactMinion dropped buffs from every stored board. The record '
      + 'budget rose from 16 KB to 24 KB (run_history.entry has no server size check). The in-game Buffs list is '
      + 'unchanged: it is not capped and keeps its own order.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/lobby/matchDetails.test.ts', 'packages/ui/src/matchDetails/matchBuffsInspect.test.tsx'], lastVerifiedAt: '2026-10-31' },
  },
  {
    id: 'R-SESSION-CLEAR-01',
    title: 'A game that ended is never offered as Continue again, even while its cloud row is still being removed',
    statement:
      'When a game ends, the cloud save row of a game session is removed BEFORE the session answers the clear (it is no '
      + 'longer held for the end-of-game settle). If that removal fails, the client removes the row the old way at once. '
      + 'Each device also remembers the games that ended (or were discarded) on it, apart from the save slot: the title '
      + 'never adopts the cloud row of one of those games as Continue, and clears that row instead. Ranked, casual and '
      + 'Practice games alike.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report relayed by Kevin, 2026-11-02', quote: 'my game finished but then I didn\x27t see my MMR go up in my profile so I refreshed and now I\x27m on round 13 again' },
      { kind: 'owner-chat', ref: 'Player report relayed by Kevin, 2026-11-02', quote: 'it keeps looping. the game ended again and now it shows CONTINUE Round 13' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-11-02', quote: 'i have also seen it where a game ends and the continue option is there' },
      { kind: 'code', ref: 'workers/versus/src/session.ts (clear op: flushClearNow); packages/ui/src/cloudSave.ts (noteRunEnded / endedRunKeys, checkAtTitle); packages/ui/src/store.ts (run end endRun(runKeyOf(next)))' },
    ],
    currentBehaviour:
      'Conforms from this PR (2026-11-02). Before it, the session held the end\x27s clear for about 8 s, and the title\x27s '
      + 'reconcile (queued right behind the clear on the client) read the still-present row and adopted the ended game as '
      + 'Continue, which looped: Continue, the same last fight, the same row.',
    example: 'Ann Save & Quits a ranked game at round 13, continues it, and wins it at round 13. Back at the menu there is no Continue. Her row was removed before the clear answered, and even if it had lingered, her device knows that game ended and clears the row.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cloudSave.test.ts', 'workers/versus/test/it/session.it.ts'], lastVerifiedAt: '2026-11-02' },
  },
  {
    id: 'R-SESSION-CLEAR-02',
    title: 'A game session never writes the save of a game that ended, and every session game sends its end clear',
    statement:
      'When a ranked, casual or Practice game that runs on a game session ends, the client always sends the end\x27s save '
      + 'clear to that session, even when it never learned a cloud revision (a session game\x27s save is held by the '
      + 'session, which answers the row\x27s revision without bumping it, so the client\x27s lease is 0 all game). Once a '
      + 'session game has ended (its clear or its rating arrived) the session never writes the save it holds to the '
      + 'account\x27s cloud row. And a saved game is only ever offered as Continue while it is a live lobby game: one whose '
      + 'own seat is out or placed, or whose table finished, is dropped like a finished one.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, 2026-11-22', quote: 'this bug is back (SAVED MATCH, Ranked, Round 14, CONTINUE, for a match that already ended)' },
      { kind: 'code', ref: 'packages/ui/src/cloudSave.ts (endRun: heldBySession); packages/ui/src/store.ts (cloudSave heldBySession, isResumableRun); workers/versus/src/core/sessionCore.ts (rate, saveDue, settled, nextAt)' },
    ],
    currentBehaviour:
      'Conforms from this PR (2026-11-22). Before it, a session game\x27s end skipped the clear because the lease was 0 '
      + '("never synced"), so the session kept the last shop\x27s save. About a minute after the game ended (the player\x27s '
      + 'live socket gone) it wrote that save to the cloud row, and any other device or browser profile adopted the ended '
      + 'game as Continue at its last round. The device that played it was spared only by its list of ended games.',
    example: 'Ann plays a ranked game on her desktop app and is knocked out in round 14. Later she opens the game in her browser. There is no saved match: the session was told the game ended, so it never wrote round 14\x27s save to her account.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cloudSave.test.ts', 'workers/versus/test/sessionCore.test.ts', 'packages/ui/src/continueNoLegacyCourse.test.ts'], lastVerifiedAt: '2026-11-22' },
  },
  {
    id: 'R-RUBY-ENGRAVED-01',
    title: 'An Engraved Ruby carries home as a Ruby',
    statement:
      'A Ruby that lands on an Engraved minion in combat goes back to the run card as a RUBY, so every "this minion\'s '
      + 'Rubies" reader (Gem Carver, Geode Guardian, Kurse, Porkbelly, Ruby Shrapnel, Rune of the Gem Golem, Rune of the '
      + 'Gem Crypt) counts it. It counts the stats that actually landed: a golden Taurus doubles the Ruby and the whole '
      + 'doubled Ruby goes home as a Ruby. Engraved means any Engrave: the EG keyword, Taurus at Start of Combat, or a '
      + 'living Transcendant beside a Dragon. A permanent Ruby on an Engraved minion is kept once, never twice. Non-Ruby '
      + 'Engraved gains are unchanged and stay labelled Engraved. Both combat sides share the one path.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-11-02 (Disco Dan board, Facetwright + Kobold Bebes)', quote: 'specifically the engraved buff being from a ruby, not all engraved buffs, but the buffs that are rubies should be counted as ruby buffs.' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts applyRubyStats (reads the landed amount + kept flag ctx.buff returns)' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-03. Before, applyRubyStats labelled only the raw pre-doubling Ruby and only on an EG keyword: '
      + 'a golden Taurus\'s doubled half and every Ruby on a Transcendant-adjacent Dragon went home as "Engraved", and a '
      + 'permanent Ruby there was carried home twice.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/rubyEngravedAttribution.test.ts'], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-ENGRAVE-05',
    title: 'Engraved is not a buff type: each kept combat gain keeps its own source',
    statement:
      'Engraved makes the stats a minion gains in combat permanent AS THEMSELVES. Each kept gain goes back to the run card '
      + 'under the source the Shop would name: a Growth cast is Growth, a Ruby is a Ruby (R-RUBY-ENGRAVED-01), a minion\'s '
      + 'buff is that minion\'s, a rune or labelled grant keeps its label. No kept combat gain is ever recorded as an '
      + '"Engraved" buff, so anything that reads a buff by its source (Ruby totals, per-card enchants, rune buff FX) sees '
      + 'the original source. Any Engrave counts: the EG keyword, Taurus, or a living Transcendant beside a Dragon, and a '
      + 'gain that is both Engraved and "permanent" is kept once. Keywords are R-ENGRAVE-03. A legacy "Engraved" row (a save '
      + 'or replay from before this rule) still loads and settles as it did. Both combat sides share the one path.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-11-03 (follow-up to the Engraved Ruby report)', quote: 'Engraved isn\'t a buff type, it just makes buffs and enchantments gained in combat permanent.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts ctx.buff permaRows + engravedLabelOf; carryBacksFor one row per label; packages/sim/src/reducer.ts settle uses the row label' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-03. Before, every kept combat gain on an Engraved body was folded into one "Engraved" buff, '
      + 'losing its source, and a permanent gift on a Transcendant-adjacent Dragon was carried home twice.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/rubyEngravedAttribution.test.ts', 'packages/sim/src/run.test.ts'], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-PERMA-LABEL-01',
    title: 'A permanent gain made in combat goes home under the name of what gave it',
    statement:
      'When a card or rune gives stats "permanently" in combat, the run card lists that gain under the name of the card or rune that gave it, one row for each giver, the same as in the Shop. '
      + 'Squatimus reads Squatimus. It is never listed under another card. Engraved gains already work this way (R-ENGRAVE-05). Both sides share the one path.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Playtest report from Mike, sent in by the owner 2026-12-23 (Bicycle Bob)', quote: 'but it goes from "bicycle bob" to "flowing monk" in shop haha' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts ctx.buffForGood (permaGifts), carryBacksFor' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-23. Before, any permanent combat gain that was not Engraved, a Ruby or self-named was listed as "Flowing Monk". A save or replay from before this still shows the old name.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/permaLabel.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-BOB-PERMANENT-01',
    title: 'Bicycle Bob: its stats are permanent, in the Shop and in combat',
    statement:
      'Bicycle Bob gives a random other Undead its stats permanently. What it gives in combat goes home with the minion, listed under Bicycle Bob (R-PERMA-LABEL-01), and an Engraved minion keeps it once, never twice (R-ENGRAVE-05).',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-24. Replaces R-BOB-COMBAT-ONLY-01 (2026-12-23), which made the combat gift last one fight because the card did not say permanently', quote: "Make bk bob's buff permanent and fix his text" },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts overflowBuffRandomTribePerPlayed' },
    ],
    contentIds: ['u3_bicyclebob'],
    currentBehaviour: 'Conforms from 2026-12-24. In v0.2.40 to v0.2.42 the combat gift ended with the fight.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3Undead.test.ts', 'packages/sim/src/permaLabel.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: "R-ANCSYS-02",
    title: "A resolved hero-power pick stays resolved across a save (Mimic's turn-1 offer never re-opens)",
    statement:
      "`deserialize` forces the SAVED `powerOffer` and `pendingPowerOffer` (absent = cleared), like the Discover family, instead of letting the fresh-run skeleton's values leak back through the merge. A Mimic who has taken the turn-1 power pick and continues a saved game is not offered it again, and a second pick is refused; an offer that was open when saved is still open.",
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ancients system audit fix brief via the lead, 2026-11-16 (F2)', quote: 'Mimic save/restore re-opens the power pick: heal powerOffer / pendingPowerOffer in deserialize like the Discover heals' },
      { kind: 'code', ref: 'packages/sim/src/state.ts deserialize' },
    ],
    currentBehaviour: "Conforms from 2026-11-16. Before, createRun('mimic') seeded the offer and the merge put it back on every Continue.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsSystem.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-ANCIENTS-RELEASE-01',
    title: 'Ancients have ONE release switch (shipped OFF), read only at run creation and pinned on the run',
    statement:
      '`ANCIENTS_LIVE` (packages/sim/src/ancientsRelease.ts) is the single switch; it ships OFF until the owner says. It is read only when a run is created '
      + '(`releaseAncients`, from createLobbyRun, createVersusRun, createGauntletRun and the generated-seat runs in autoplayRun '
      + 'and botSeat) and the run carries `ancientsEnabled` + its meter, so a flip never changes an in-flight, saved, restored or '
      + 'replayed run (deserialize merges a save over a plain createRun, which never reads the switch). When on, every player '
      + 'door is on: ranked and casual lobby, Practice (God Mode too), Gauntlet, Versus 1v1, Group, Duos and Ranked Duos. Never '
      + 'on: the Tutorial, a set without Ancients (only Sets 2 and 3, `ancientsSetSupported`), a hero without all six pairings '
      + 'written (`heroHasAncientPairings`: Runesmith and Guardian today). The Scene Builder ignores the switch and keeps its toggle. '
      + 'Flipping it ON must bump VERSUS_CF_PROTOCOL past 4 in the same PR (4 since R-DUOS-PASS-WAITS-01) (R-VERSUS-WORKER-RULES-01; a tripwire test enforces it).',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner via the lead, 2026-11-16 (release for the 2026-11-17 trailer)', quote: "Ancients will go live everywhere, so build the flip to turn them on/off as needed. When on, they're live everywhere" },
      { kind: 'owner-chat', ref: 'Owner via the lead, 2026-11-16 (later the same day)', quote: "Ship the ancient switch off. I'll tell you when to turn it on." },
      { kind: 'code', ref: 'packages/sim/src/ancientsRelease.ts; packages/sim/src/lobby/runLobby.ts createLobbyRun; packages/sim/src/versus/run.ts createVersusRun' },
    ],
    currentBehaviour: 'Conforms from 2026-11-16 (feat/ancients-release-switch). Switch turned ON 2026-11-17 (owner: "okay turn on ancients"): every new player run in a supported set has Ancients. Before, only the Scene Builder and a DEV Duos seam could turn Ancients on.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsRelease.test.ts', 'packages/ui/src/versus/ancientsReleaseProtocol.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-OPS-RETENTION-01',
    title: 'A daily, batched retention cleanup deletes only stale leftovers, never a match row or a user who owns anything',
    statement:
      'pg_cron runs `ops.retention_run(false)` daily at 03:37 UTC (`ops-retention`). Each enabled `ops.retention_rules` row deletes at most its '
      + '`batch_limit` rows per table: perf runs older than 60 days; the submissions and rounds of 1v1 Versus matches COMPLETE more than 30 days; '
      + 'the submissions, fights and rounds of Group / Duos matches COMPLETE more than 30 days; and anonymous auth users idle 30 days whose id is '
      + 'in no user-linked column. The match rows (versus_matches, versus_group_matches) and the Group seats are never deleted, nor any child row '
      + 'of a live or recently ended match, nor any non-anonymous user. The user-linked columns are read from the catalog at every run (every uuid '
      + 'or uuid[] column with a foreign key to auth.users, plus every uuid column named like a user reference), so a table added later is covered '
      + 'without editing the function. `ops.retention_run(true)` (the default) is a dry run: counts only. Only service_role / postgres may call it.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Lead brief 2026-11-22, relaying the owner approval (the brief words, not the owner words)', quote: 'owner approved building it 2026-11-22' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-27-ops-retention.sql; docs/ops/retention.md' },
    ],
    currentBehaviour: 'Conforms once the lead applies 2026-11-27-ops-retention.sql (not applied by this PR). Before, perf runs, finished Versus child rows and empty guests only grew.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/opsRetention.db.test.ts'], lastVerifiedAt: '2026-11-22' },
  },
  {
    id: 'R-OPS-ANALYTICS-EXCLUDE-01',
    title: 'Dev analytics leave out test accounts: registered Versus bots, Claudebots, and anonymous accounts with no handle',
    statement:
      'analytics.excluded_users() is the single filter every dev-dashboard read goes through. It returns the registered Versus test bots, every '
      + 'profile whose handle starts with "claudebot", and every anonymous auth user with no profile handle (the accounts our headless test runs '
      + 'create). An anonymous guest who picks any handle is counted again. The dashboard health card counts failing checks by name whether '
      + 'ops.health_status sends them as an array or as one comma-joined string.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-11-23 on New players 15', quote: 'we have only had 5 players play this game in the last 30 days' },
      { kind: 'code', ref: 'supabase/migrations/2026-11-30-analytics-exclude-test-guests.sql; apps/dash/src/sections.ts' },
    ],
    currentBehaviour: 'Conforms once 2026-11-30-analytics-exclude-test-guests.sql is applied. Before, 44 nameless test guests showed as new and ranked players, and the health card read "52 checks failing" for 4.',
    enforcement: { kind: 'scenario', refs: ['apps/dash/src/server/analytics.db.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SESSION-SAVE-MOVED-01',
    title: 'A resumed game is never told it moved to another device when only this device played it',
    statement:
      'A saved ranked, casual or Practice game that this device left and resumed is never stopped with "Your game moved" '
      + 'and never rolled back, unless another device really continued it. The account\x27s cloud row of the same run that '
      + 'THIS device wrote (directly, or through the game\x27s session, which writes it under this device\x27s id) is this '
      + 'device\x27s own: its revision is taken, never reported as a move. Continue\x27s claim is passed on to the game\x27s '
      + 'session at once, and a session whose write is refused by a row this same device wrote on the same run takes that '
      + 'revision and writes again. A session that did mark the run moved lets it go as soon as the client saves at or past '
      + 'the revision it moved to. The title never adopts a cloud copy this device wrote over a local save that is further on '
      + 'in the game (it pushes the local one). The owner of a game that ended abandoned (left on the title) may reopen its '
      + 'live link on Continue, so the resumed game is live and watchable again. Every "Your game moved" screen is reported '
      + '(client_crash_reports, kind cloud_moved).',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report (Rooks, Discord), 2026-11-28', quote: 'I played a few rounds then it essentially errored out ... took me back to the few rounds before' },
      { kind: 'owner-chat', ref: 'Owner via coordinator, 2026-11-28', quote: 'Owner approved: fix the Rooks issue.' },
      { kind: 'code', ref: 'packages/ui/src/cloudSave.ts (adoptOwnLostWrite, claim, checkAtTitle, saveProgress); packages/ui/src/store.ts (onCloudMoved); workers/versus/src/core/sessionCore.ts (save, flushed, ownLineage); workers/versus/src/core/liveCore.ts (reopenAbandoned); workers/versus/src/session.ts (reopensAbandoned)' },
    ],
    currentBehaviour:
      'Conforms from this PR (client) once the hub worker is deployed (the session and live-link parts). Before it, a '
      + 'session game\x27s save was held on the hub, which answered the row\x27s old revision, while Continue\x27s claim bumped '
      + 'the row on Supabase past it. The session\x27s next write was refused, it marked the run moved for good, and every '
      + 'later save of the game showed "Your game moved"; loading "the newer game" brought back the row, which still held '
      + 'the save from when the player left. Leaving to the title also ended the live link for good, so the resumed game '
      + 'was never watchable and the session wrote every save to Supabase a minute after it arrived.',
    example: 'Ann leaves her ranked game at round 6 to play Versus, then presses Continue. She plays rounds 7 to 12 with no interruption, and if she alt-tabs to chat between rounds nothing pops up. Her saved game is at round 12, never back at round 6.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/sessionSaveMoved.test.ts', 'workers/versus/test/sessionCore.test.ts', 'workers/versus/test/liveCore.test.ts', 'packages/ui/src/errorReport.test.ts'], lastVerifiedAt: '2026-11-28' },
  },
  {
    id: 'R-GAME-RANK-02',
    title: 'The rank of a game reads on the current ladder in every game view, whichever ladder it was stamped on',
    statement:
      'When the rank ladder changes shape, a game recorded on the old ladder shows the division it maps to on the '
      + 'current ladder, by the same conversion applied to the rank and Career history, so one game never shows '
      + 'two different ranks in Recent Games and the Career. A stored rank stamp names the ladder it was written on '
      + '(run_telemetry derived.rankAtStart v: 2 = the MMR ladder of 2026-11-28, 24 divisions of 250; v: 1 or no v = the '
      + 'old 18-division ladder), and an old stamp is converted when it is read, never shown raw against the new divisions. '
      + 'An old stamp that does not fit the old ladder shows no rank (never a guessed one). The stamped medal is the medal '
      + 'the game was played in and is never rewritten.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner reply 2026-11-28, on the reported MMR-ladder bug (old Recent Games rows read raw on the new ladder: old Gold II as Silver IV)', quote: 'Yes, fix it' },
      { kind: 'owner-chat', ref: 'MMR ladder rulings 2026-11-28 (R-RANK-MMR-02): existing ranks and history convert in place', quote: 'Convert history too' },
      { kind: 'fix-pr', ref: 'PR #2914 (feat/mmr-ladder): packages/sim/src/rankAtStart.ts (rankAtStartOf stamps v: 2; parseRankAtStart converts a v: 1 stamp with convertV1Position); packages/ui/src/gameRankData.ts (telemetryGameRankOf reads through parseRankAtStart)' },
    ],
    currentBehaviour:
      'Conforms from PR #2914 (2026-11-28). Before the fix, Recent Games read derived.rankAtStart.divisionIndex raw against '
      + 'the 4-division medals, so an old Gold II (index 7) showed as Silver IV and an old Ascendant III (17) as Diamond II, '
      + 'while the Career row of the same game (run_history, converted by the migration) was right. The telemetry rows '
      + 'themselves are not rewritten; the balance export (playerReport) still exports the raw stamp, documented as old-ladder before 2026-11-28.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/gameRank.test.tsx', 'packages/ui/src/telemetryRankAtStart.test.ts'], lastVerifiedAt: '2026-11-28' },
  },
  {
    id: "R-GRIFF-ENGRAVED-01",
    title: "Griff is not Engraved: it keeps no combat gains. An Engraved copy summoned from hand still carries its gains home",
    statement: "Griff has no keyword (owner 2026-12-10; it was Engraved from 2026-12-04). A Griff on the board keeps nothing it gains in a fight, and the copy a Griff in hand summons keeps nothing either: the card in hand is the same after combat. The engine rule built for the Engraved Griff stays for any body that is Engraved: a copy summoned from the hand that is Engraved (the keyword granted to the hand card) carries the gains it kept home to that hand card after combat (the hand carry-back, R-HAND-02), each under its own source (R-ENGRAVE-05). Both combat sides work the same way.",
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10', quote: "Remove engraved from Griff." },
      { kind: 'card-text', ref: 'b2_griff', quote: 'When a different friendly **Beast** dies in combat, summon this from hand. (Once per combat)' },
      { kind: 'code', ref: 'packages/content/src/cards/set5/beasts.ts b2_griff keywords []; packages/core/src/combat/simulate.ts summonCopyFromHand stamps fromHandUid, carryBacksFor engravedHandCopy; packages/sim/src/reducer.ts playerHandBuffs label' },
    ],
    currentBehaviour: "Conforms since 2026-12-10. From 2026-12-04 Griff carried Engraved natively (owner: \"give Griff the Engraved keyword\"), so a board Griff and a hand copy both kept their combat gains. Griff comes from Griff's Nest (The Outskirts and Cascades) and Hibernator's Quest (Cascades).",
    contentIds: ['b2_griff', 'rune_griffs_nest'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/griffEngraved.test.ts'], lastVerifiedAt: '2026-12-10' },
  },
  {
    id: 'R-SETTINGS-SYNC-01',
    title: 'Settings follow the signed-in account from one computer to the next',
    statement:
      "A signed-in player's settings are the same on every computer they sign in on. A setting is still saved on the device first, so offline play and guests are unchanged; "
      + "a guest's settings never leave the device. Each setting carries when it was last changed: when two computers disagree the most recent change wins, setting by setting, "
      + 'so two computers that changed different settings both keep their change. A computer whose setting is still at its default never overwrites the account. '
      + 'Settings about one machine or screen stay with that machine: the Video tab, key bindings and the per-person mute lists. '
      + 'A value the game does not accept, or a setting this build does not know, is left alone and never applied.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-08, relaying player feedback', quote: "I play on different computers and my settings don't save between computers. I turned on spectator messages on one computer but then it didn't carry over to this computer." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-08, on the proposed split (Social + audio synced, video settings per machine)', quote: 'Yes, build it' },
      { kind: 'code', ref: 'packages/ui/src/settingsSync/settingsSync.ts (scanSettings, applyRemote, createSettingsSync); packages/ui/src/settingsSync/syncedSettings.ts (the list); packages/ui/src/store.ts (the three store settings, the account-startup sync); supabase/migrations/2026-12-30-account-settings.sql (account_settings, sync_account_settings)' },
    ],
    currentBehaviour:
      'Conforms in the client from 2026-12-08 (feat/settings-sync). The server half is the migration 2026-12-30-account-settings.sql, which the owner runs in Supabase: until it is run every call answers absent and the feature is off for the session, so settings stay per device as before. '
      + 'The Game and Cosmetics tabs and the Spectating switches are synced as well (a builder reading of the ruling, which named Social and audio). '
      + 'PARTIAL: the in-game Esc menu copies the audio levels when it opens, so settings that land while it is open show on its next open.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/settingsSync/settingsSync.test.ts', 'packages/ui/src/settingsSync/syncedSettings.test.ts', 'packages/ui/src/settingsSync/accountSettings.db.test.ts'], lastVerifiedAt: '2026-12-08' },
  },
  {
    id: 'R-ACCOUNT-DELETE-01',
    title: 'A player can delete their account from Settings; it is erased after 14 days unless they cancel',
    statement:
      'Any player, a guest included, can ask to delete their account from Settings > Account. The game makes them type their name (the word DELETE when they have none) first. '
      + 'Nothing is erased for 14 days: during that time the same row shows the date and a "Keep my account" button, and asking again never moves the date. '
      + 'After 14 days the account and everything on it is erased for good: name, rank, progress, Aether, skins, packs, friends, messages, guides and the saved game. '
      + 'Boards the player already played stay in the opponent pool and in other players\' match history under an alias ("Deleted player #a1b2c3") that cannot be traced back to them. '
      + 'The game never shows a delete button it cannot honour: with the server side missing or unreachable the row is not there.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-13, on the four proposed choices (keep past boards without the name, "Deleted player" in history, a 14-day grace period, type the name to confirm)', quote: 'Use recommendations' },
      { kind: 'code', ref: 'supabase/migrations/2027-01-02-account-deletion.sql (request_account_deletion, cancel_account_deletion, account_deletion_status, maint.account_purge_run, the scrub map); packages/ui/src/accountDeletion.ts; packages/ui/src/partyHome/DeleteAccount.tsx; packages/ui/src/partyHome/pages/PhSettings.tsx (AccountTab)' },
    ],
    currentBehaviour:
      'Conforms in the client from 2026-12-13 (feat/account-deletion). The server half is the migration 2027-01-02-account-deletion.sql, which the owner runs in Supabase: until it is run every call answers absent and the row is left out. '
      + 'PARTIAL, each listed in docs/design/2026-12-13-account-deletion.md (replay files and the friends-hub record are covered by R-ACCOUNT-DELETE-02): '
      + 'text keys that hold the old name with no player id beside them (lobby_fights run keys, moderation log rows) keep it; copies inside other players\' saved runs and replays keep it; '
      + 'the name filter does not yet stop a living player from naming themselves "Deleted player". A pending deletion is shown only in Settings, not at sign-in.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/accountDeletion.db.test.ts', 'packages/ui/src/partyHome/deleteAccount.test.tsx'], lastVerifiedAt: '2026-12-13' },
  },
  {
    id: 'R-ACCOUNT-DELETE-02',
    title: 'A deleted account\'s replays are erased; its snapshots stay under the alias',
    statement:
      'When an account is erased, every replay of that player\'s own games goes with it: the recording can no longer be watched by anyone, and the stored file is removed. '
      + 'The game itself stays in the records with its result and final board, and the player\'s snapshots stay in the opponent pool, all under the alias. '
      + 'The account\'s id survives the erasure only on a server-side queue, and only until the parts held outside the database (the replay files, the friends-hub record) are gone. '
      + 'Nothing outside a deleted account\'s own folder can ever be removed by that clean-up.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-14, on "Should a deleted player\'s replays be erased, or kept watchable with the name removed?"', quote: 'Erase them' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-14, confirming snapshots are unaffected', quote: 'confirming - we will keep a deleted players snapshots' },
      { kind: 'code', ref: 'supabase/migrations/2027-01-03-account-erasure.sql (maint.account__erase_replays, maint.account_erasure_queue, account_erase_cf_due / account_erase_cf_done, the two Storage policies); workers/versus/src/accountErase.ts; workers/versus/src/hub.ts (eraseAccount); workers/versus/src/hubWorker.ts (the hourly cron)' },
    ],
    currentBehaviour:
      'Conforms in code from 2026-12-14 (feat/account-deletion-erase), proven against PGlite and with a faked Storage and hub. NOT yet proven against the live Storage API: the owner applies the migration and the hub Worker ships with the next release; until both, the queue is not drained (the purge still clears the replay from the rows). '
      + 'PARTIAL: a sign-in token issued before the erasure stays valid for up to an hour, so a still-open game could reconnect to the hub and leave a fresh presence record after the clean-up; '
      + 'a replay another player recorded of their own game keeps the boards they fought (R-ACCOUNT-DELETE-01 lists it). '
      + 'The same migration also fixes the purge failing on a database that lacks duo_runs or duos_match_history (an untyped text append).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/accountErasure.db.test.ts', 'workers/versus/test/accountErase.test.ts'], lastVerifiedAt: '2026-12-14' },
  },
  {
    id: 'R-ACCOUNT-DELETE-03',
    title: 'An erased account leaves its id in no report, moderation or diagnostics record; crash reports expire',
    statement:
      'When an account is erased, its id must not survive in any record kept about it, whether or not that record is tied to the account by the database: crash and error reports, bug reports, message reports, name flags, the moderation log and the write-failure log. '
      + 'A record that is still useful with nobody attached (a crash report, a bug report, a moderation action) stays without the id and without the player\'s name; a record that is only about that player (a report against them, a flag on their name) is deleted. '
      + 'Diagnostics are not kept for ever: crash, error and phone performance reports are deleted after 180 days. '
      + 'Any new table that stores a player id must either be tied to the account so it is erased with it, or be added to the erasure step.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-14, on "Do you want me to fix items 1 to 3 in the game so the policy can promise full deletion, or word the policy around them for now?" (crash and bug reports kept for ever and surviving deletion; report and moderation records keeping the id; fonts loaded from Google)', quote: 'Fix them' },
      { kind: 'code', ref: 'supabase/migrations/2027-01-04-account-erasure-reports.sql (maint.account__erase_reports, maint.diagnostics_prune, the diagnostics-prune cron job)' },
    ],
    currentBehaviour:
      'Conforms in SQL from 2026-12-14 (feat/account-erasure-reports), proven in PGlite; takes effect when the owner applies the migration. '
      + 'PARTIAL: bug reports have no expiry (they are the bug board\'s work queue) and keep the description the player typed and the game state, which can hold names; '
      + 'a report filed by ANOTHER player keeps up to 12 lines of chat context that can include the erased player\'s name until that report expires at 180 days; '
      + 'the "any new table" clause is not machine-checked.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/accountErasureReports.db.test.ts'], lastVerifiedAt: '2026-12-14' },
  },
  {
    id: 'R-PERSIST-02',
    title: 'Continue never repeats a choice or a visit the start of the game already gave',
    statement:
      'What a hero is given at the start of the game (a choice to make, a Runeforge visit booked for a later turn) happens once. '
      + 'After it is used, closing the game and pressing Continue never brings it back, on any device. One that is still open or still ahead is kept as it was.',
    domain: 'persistence',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report relayed by Kevin, project thread, 2027-01-01', quote: 'Mobile: storyteller initial quest selection screen pops up on every game resume for that match' },
      { kind: 'code', ref: 'packages/sim/src/state.ts deserialize (questOffer, epicForgeWave)' },
    ],
    example: 'You pick an adventure as The Storyteller, close the game and press Continue: you are back in your Shop, on the same Quest with the same progress.',
    currentBehaviour:
      'Conforms from 2027-01-01. Before, every Continue offered The Storyteller his adventures again (a second pick swapped the Quest and kept the count), '
      + 'and every Continue after turn 8 gave Guardian another Epic Runeforge the next turn. Guardian was found while checking every hero; no player reported him.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/resumeRunStart.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
];
