/**
 * APPROVED RULES — domain `runes`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const RUNES_RULES: GameRule[] = [

  // ── Triage round 2 (2026-08-27): the STANDING rules the owner's 24 rulings established. ──────────────
  // Rune-duplicate family rules R-RUNEDUP-01..08 (decisions.json q-runedup-*; implementation rides
  // feat/rune-duplicate-stacking, pinned by the runeSwallowScan lane), the two order rules, the
  // non-stacking best-of rule, and the per-phase Shout-charge rule.
  {
    id: 'R-RUNEDUP-01',
    title: 'Rune duplicates: recurring & per-event runes stack',
    statement:
      'A second copy of a recurring or per-event rune makes the effect fire once more each time it recurs: '
      + 'two Coffers = +2 max Gold at End of Turn; two Flagship = Dwarves get +4/+4 '
      + 'per Shop spell. Each additional copy adds one more fire per recurrence.',
    domain: 'runes',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-runedup-recurring (triage round 2, 2026-08-27)', quote: 'APPROVE — second copy doubles the recurrence.' }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27, feat/rune-duplicate-stacking): a second copy adds one more fire per recurrence; the runeSwallowScan surface re-alarms if a duplicate ever swallows again.',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-02',
    title: 'Rune duplicates: threshold runes double the payoff, not the meter',
    statement:
      'A second copy of a threshold/meter rune doubles the OUTPUT paid when the threshold is reached — the '
      + 'threshold itself is unchanged: two Returning Pack = every 5 Beast summons (its threshold since owner 2026-12-03) yields 2 '
      + 'random Beasts. (Not parallel meters, and never a naive threshold sum.)',
    domain: 'runes',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'decisions.json q-runedup-threshold (triage round 2, 2026-08-27)',
      quote: 'A second copy copy should double the output. i.e. 2 rune of the returning pack, every 6 beast summons you\'d get 2 random beasts, etc.',
    }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27, feat/rune-duplicate-stacking); pinned by the runeSwallowScan surface.',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-03',
    title: 'Rune duplicates: repeat runes gain +1 repetition per copy',
    statement:
      'Each copy of a repeat rune (extra Shout/Rally/Echo/spell/hero-power/Improve/Triple-Reward fires) adds '
      + 'one more repetition: two Wishbone = the hero power fires 3 times; two '
      + 'Adventuring = Rallies trigger 3 times. Rides the existing extraTriggerFires / per-family folds.',
    domain: 'runes',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-runedup-repeat (triage round 2, 2026-08-27)', quote: 'APPROVE — +1 repetition per copy for the whole repeat family.' }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27, feat/rune-duplicate-stacking); pinned by the runeSwallowScan surface.',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-04',
    title: 'Rune duplicates: one-shots re-grant, banking when immediate value is impossible',
    statement:
      'A duplicate one-shot rune fires its reward again immediately; when the immediate re-fire would still '
      + 'give no value, the effect banks and fires next turn (a second Armory grants its 10 '
      + 'Attachments next turn — hand cap). Muster with 2 copies covers the first 2 refreshes '
      + 'that turn. Ornate Clock is unique — a duplicate does nothing. Held Strength is '
      + 'to be redesigned from a one-shot into a "Start of Combat: give xyz" rune.',
    domain: 'runes',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'decisions.json q-runedup-oneshot (triage round 2, 2026-08-27)',
      quote: 'this should re-fire the one-shot reward again, but in the case where they would still get no value if done immediately, it should stack the effect for next turn. … rune of the ornate clock should do nothing if duplicated, that one is unique. rune of the held strength should not be a one-shot rune and should be a "Start of Combat: give xyz" rune so fix that too.',
    }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27): one-shots re-grant or bank, Ornate Clock stays unique, and Held Strength is now a Start-of-Combat grant (the left and right-most minions gain the stats of the left-most card held in hand when the combat was built).',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-05',
    title: 'Rune duplicates: repeatable boolean combat flags fire once per copy',
    statement:
      'Every boolean combat flag whose effect can meaningfully repeat fires once per copy — flagCopies '
      + 'becomes live for the whole family, exactly as the rune-granted Avenge dispatchers already consume '
      + 'it (two Rallying = the left-most Rally triggers twice at Start of Combat). A flag that '
      + 'genuinely cannot repeat falls back to the universal sweetener (R-RUNEDUP-06).',
    domain: 'runes',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-runedup-boolean-flags (triage round 2, 2026-08-27)', quote: 'APPROVE — fire-once-per-copy for repeatable boolean flags, sweetener for the true one-offs.' }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27): `flagCopiesOf` is consulted by every repeatable boolean flag (Warding triples once per copy, Rallying fires the left-most Rally once per copy, …).',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-06',
    title: 'Rune duplicates: the universal sweetener floor',
    statement:
      'A duplicate rune purchase is NEVER a dead buy. Any duplicate that cannot meaningfully stack instead '
      + 'grants an immediate consolation: Gold equal to half the rune\'s cost rounded up, plus a free Shop '
      + 'refresh. This is the fallback for every non-stacking duplicate, including via Duplication.',
    domain: 'runes',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-runedup-sweetener-floor (triage round 2, 2026-08-27)', quote: 'APPROVE — half cost rounded up in Gold + a free refresh.' }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27): the reducer pays half the cost rounded up in Gold plus a free refresh for every non-stacking duplicate.',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-07',
    title: 'Rune duplicates: the forge filter',
    statement:
      'The Runeforge stops offering a rune the player already owns when its duplicate would only pay the '
      + 'sweetener (no real stacking behaviour). Runes whose duplicates stack (R-RUNEDUP-01..05, 08) stay '
      + 'offerable. Duplication still reaches everything; the sweetener backstops that path.',
    domain: 'runes',
    status: 'approved',
    evidence: [{ kind: 'owner-chat', ref: 'decisions.json q-runedup-forge-filter (triage round 2, 2026-08-27)', quote: 'APPROVE — filter non-stacking owned runes out of forge offers; ship with the sweetener.' }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27): the forge filters owned sweetener-only runes out of its offers.',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNEDUP-08',
    title: 'Rune duplicates: unique engines double their output where possible',
    statement:
      'Duplicates of bespoke-engine runes double the effect when a doubling reading exists: two '
      + 'Structure = 2 random Shop spells per trigger; two Summoning = Imps get +4/+4; two '
      + 'Contraband = double the Ale/Ruby output per trigger. Engines with no sensible doubling fall back '
      + 'to the universal sweetener (R-RUNEDUP-06).',
    domain: 'runes',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'decisions.json q-runedup-unique-engines (triage round 2, 2026-08-27)',
      quote: 'generally, try and double the effect when possible. rune of structure = you get 2 random shop spells. rune of summoning = your imps get +4/+4, rune of contraband doubles the output of the ale/ruby per trigger etc.',
    }],
    currentBehaviour: 'Conforms — shipped in #1264 (2026-08-27); the doubled Summoning step is also why #1285 fixed the SINGLE copy to its printed +2/+2 (R-RUNE-SUM-01).',
    enforcement: { kind: 'oracle', refs: ['runeSwallowScan'], lastVerifiedAt: '2026-08-27' },
  },
  {
    id: 'R-RUNE-SUM-01',
    title: 'Summoning pays the +2/+2 it prints — the text is the contract',
    statement:
      'When a rune\'s printed step and its factory disagree, the PRINTED step is the contract: Summoning '
      + 'improves your Imps by +2/+2 per spell cast (the factory paid +1/+1). Mastery and a second copy '
      + 'multiply that step (+4/+4), which is how the owner\'s duplicate ruling fixed which side was right.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'decisions.json q-runedup-unique-engines (2026-08-27)', quote: 'rune of summoning = your imps get +4/+4' },
      { kind: 'fix-pr', ref: '#1285 (2026-08-28) — the text oracle surfaced the drift' },
    ],
    contentIds: ['rune_summoning'],
    currentBehaviour: 'Conforms — #1285: the step is a named constant read by the single copy, Mastery and extra copies.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runes.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-RUNE-01',
    title: 'Ornate Clock pays its printed 2 Gold on resolve, exactly once',
    statement:
      'A `scheduleRuneforge` reward that carries `gold` pays it when the reward RESOLVES on the Epic branch: '
      + 'Ornate Clock ("Gain 2 Gold. Visit the Epic Runeforge next turn instead of turn 9") adds 2 Gold '
      + 'to the run the moment it is bought, arms one deferred Epic forge for the next turn and stands the turn-9 '
      + 'visit down. The Gold is paid once: nothing is banked for the turn the forge opens, and a duplicate Clock '
      + '(a ruled-unique rune) pays nothing. The Basic branch (The Runeforge quest) keeps paying its Gold on the turn '
      + 'its forge opens. The printed number and the reward\'s `gold` agree.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Runeforge batch)', quote: 'fix rune of ornate clock' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts applyQuestRewardInner case scheduleRuneforge (the Epic branch pays `r.gold` via gainGold); packages/content/src/runes.ts rune_ornate_clock; packages/sim/src/docbot/textOracleEconomy.ts runeEconomySubjects (the Epic-branch Gold is an immediate leaf)' },
    ],
    contentIds: ['rune_ornate_clock'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then the reward carried `gold: 2` but only the Basic branch of '
      + '`scheduleRuneforge` ever read it, so the Clock moved the forge and never paid; the text oracle had the rune '
      + 'pinned OUT of its economy check for that reason. The reducer now pays on resolve, the oracle reads the '
      + 'Epic-branch Gold as an immediate promise and the Clock is back inside the reconciliation.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeforgeClockEpicBoardfit.test.ts', 'packages/sim/src/docbot/textOracleEconomy.test.ts', 'packages/sim/src/ownerBugs0826.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-02',
    title: 'Two Epic forges booked for one turn are both opened, never dropped',
    statement:
      'Epic Runeforge bookings are COUNTED, not flagged. `epicForgeWave` names the turn and `epicForgeCount` how '
      + 'many forges are booked for it; `pendingEpicRuneforge` is the number waiting to open. A Guardian (Runeguard, '
      + 'turn 8 booked at run creation) who buys Epic Forge (turn 8) gets TWO Epic forges on turn 8, '
      + 'opened one after the other: the second opens the moment the first is bought or skipped, on the same turn, '
      + 'ahead of the Basic forge and any Discover in the start-of-turn order (power pick, Epic forges, Basic forge, '
      + 'Discovers). Each forge draws its own offer from its own seeded stream (run seed, turn, and the forge\'s '
      + 'index on that turn) and prefers runes the earlier forge did not show, so the two offers differ and a replay '
      + 'reproduces both. A non-Guardian holding the rune gets one forge on turn 8. The universal turn-9 Epic forge, '
      + 'the Runesmith\'s turn 5 and the universal turn-6 Basic forge are unchanged, and the Ornate Clock still '
      + 'moves rather than adds. A save taken while the first forge is open restores with the second still pending; '
      + 'a save written before the count existed reads its boolean as one forge.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Runeforge batch, Guardian + Rune of the Epic Forge)', quote: 'can we just book 2 runeforges here' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts bookEpicForge / pendingEpicForges / openEpicRuneforge (per-index stream + avoid set) / openNextStartOfTurnModal (one Epic forge per pass) / advanceCombat (the booked count becomes pending); packages/sim/src/state.ts epicForgeCount, epicForgesOpened, pendingEpicRuneforge' },
    ],
    contentIds: ['rune_epic_forge'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then `pendingEpicRuneforge` was a boolean and `epicForgeWave` a single '
      + 'slot: the rune bought by a Guardian found turn 8 taken and slid to a deferred next-turn forge (audit find '
      + '2026-08-06), and any two arms on one turn collapsed into one forge. Open edge, unchanged in kind from '
      + 'before: an ADOPTED Guardian power (Void, Power Shifter) books a forge each time it is adopted; the old '
      + '`!epicForgeWave` guard only suppressed a re-adoption while a booking was still ahead.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeforgeClockEpicBoardfit.test.ts', 'packages/sim/src/runes.test.ts', 'packages/sim/src/docbot/heroPowerStagers.test.ts', 'packages/sim/src/heroBatchAug22.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-03',
    title: 'A tribe rune fits the board at 2 of the tribe (Basic forge) or 3 (Epic forge); All types count as one of every tribe',
    statement:
      'A rune whose text names a TRIBE "fits the board" only when the 7 board slots hold at least '
      + 'BASIC_FORGE_TRIBE_FIT (2) minions of that tribe at a Basic forge and at least EPIC_FORGE_TRIBE_FIT (3) at an '
      + 'Epic forge. The hand does not count. A minion that counts as every tribe (`universalTribe`, or the '
      + 'per-instance `allTribes` flag) counts as ONE toward EVERY tribe; a dual-tribe minion counts once for each '
      + 'of its tribes. This one threshold drives BOTH halves of the forge: the guarantee (one offered slot follows '
      + 'the board when any following rune exists) and the pivot discount (40%, Basic 1-2 / Epic 2-4 Gold, only on '
      + 'runes that do NOT fit). TRIBES ARE THE ONLY FIT (owner 2026-12-10): the mechanic words a rune prints (Rally, '
      + 'Echo, Shout, Avenge, Consume, Ruby, Ale, spells, Gold, summon) no longer make it fit a board that has that '
      + 'mechanic. A rune fits when it is a rune of at least one tribe the player is "in"; a rune of no tribe never fits. '
      + 'SECOND TRIBE (owner 2026-12-10: "if the player is in 2 tribes, another rune has a 30% chance to be of the tribe not '
      + 'guaranteed"): a player in 2 or more tribes rolls 30% for each of those tribes the offer holds no rune of; a hit '
      + 'replaces one slot that matches none of the player\'s tribes with a random rune of that tribe, never a matching slot.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Runeforge batch, the board-fit rule)', quote: 'what is the logic for a rune that \'fits the board\' though? for basic, it should be at least 2 of a tribe type, and for epic it should be at least 3 of a tribe type. make sure all types count as 1 of everything.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (Runeforge offer rules)', quote: 'I wanna remove the mechanic matching piece. It should just have the tribe based matching. Match at least 1 tribe that a player is "in" which is 2 or more at basic and 3 or more at epic.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts BASIC_FORGE_TRIBE_FIT / EPIC_FORGE_TRIBE_FIT / boardTribeCounts / boardSynergyTags / drawRuneOffer; packages/content/src/runeSynergy.ts (the rune-side tags); packages/sim/src/recruit.ts isTribe' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then one minion of a tribe tagged the board with that tribe at either '
      + 'forge, so a single stray Beast made every Beast rune "follow the board" and shielded it from the pivot '
      + 'discount. Deferred by the owner ("thats fine for now, but flag it for when set 3 is live"): Spirit / '
      + 'Celestial / Starform / Reveler are not yet rune-side keywords, so a Set 3 rune draws the pivot discount '
      + 'against a Set 3 board until they are added (roadmap, Rune build-out).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeforgeTribeOnly.test.ts', 'packages/sim/src/runeforgeClockEpicBoardfit.test.ts', 'packages/sim/src/runes.test.ts'],
      lastVerifiedAt: '2026-12-10',
    },
  },
  {
    id: 'R-RUNE-04',
    title: 'A rune is offered only in a run whose pinned set and rolled tribes fit it; a tribe tag alone keeps it out of a set that never fields that tribe',
    statement:
      'The Runeforge (`runeforgePool`) offers a rune only when BOTH gates pass: the rune\'s `sets` (absent = every '
      + 'set) includes the run\'s PINNED set, and the rune\'s `tribes` (absent = untagged) shares at least one tribe '
      + 'with the run\'s rolled `tribes`. A run rolls its tribes from its set\'s `SETS[set].tribes` roster only, so '
      + 'tagging a rune with a tribe a set does not field is a complete exclusion from that set — no `sets` edit '
      + 'needed. Deathtouched Apple ("When a minion Rises, give it Rise") is tagged Undead (Rise is the '
      + 'Undead keyword): it can never appear in a Set 2 run (Set 2 fields no Undead) and still appears in a Set 1 or '
      + 'Set 3 run that rolled Undead. Hoardcalling ("get a Hoardflame or Dragonflame") is tagged Dragon by '
      + 'owner ruling (its rewards are Dragon spells): it is offered only in a run that rolled Dragons, never in Set 3. '
      + 'A tag is honest only when the text names the tribe or its keyword / content '
      + '(`tribeGate.test.ts` audits every tag; a keyword-only naming needs an owner ruling recorded there). '
      + 'Archiving is the other exclusion: an archived rune (`ARCHIVED_RUNES`) is in neither forge stock in ANY set '
      + 'but stays in `RUNE_INDEX`, so a saved run or replay that holds it keeps its badge, text and reward.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-23 (Balance 9/23, archives and Picnic)', quote: 'make deathtouched apple an undead rune, so it is not in set 2' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-23 (Balance 9/23, archives and Picnic)', quote: 'archive rune of emberline from all sets' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (Hoardcalling tag)', quote: 'hoardcalling should have a dragon tag' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts runeforgePool (the `sets` + `tribes` filters); packages/content/src/sets.ts SETS[*].tribes + selectRunTribes; packages/content/src/runes.ts rune_deathtouched_apple + rune_hoardcalling tribes / ARCHIVED_RUNES / RUNE_INDEX' },
    ],
    contentIds: ['rune_deathtouched_apple', 'rune_hoardcalling'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then the Apple carried no tribe tag and was offered in every set, Set 2 '
      + 'included, where Rise has almost nothing to act on. Eleven runes were archived the same day (Emberline, '
      + 'Centerline, Cindergem, Second Litter, Spare Chair, Moonhowl, Taurus, Ashen Heir, Old Pack, Open Market, '
      + 'Warpath) — out of every forge, still resolvable by id. Hoardcalling lost its Dragon tag in the 2026-09-23 '
      + 'rework (#1669) and got it back 2026-09-24.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/tribeGate.test.ts', 'packages/sim/src/set3RuneRoster.test.ts', 'packages/sim/src/runes.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-RUNE-05',
    title: 'Bubble Crown counts EVERY spell cast (Rubies, Gifts, Shop spells), not only Shop spells',
    statement:
      'Bubble Crown ("When you cast N spells, your spells gain +6/+6. (Once)") advances on EVERY spell '
      + 'cast: a Shop spell (a Clue or Tower Shield included), a Gift and a Ruby each count once per cast, whether or not '
      + 'Spellstone is held. It rides the `anySpell` threshold meter, which the every-spell chokepoint '
      + '(`noteSpellForCountRunes`) advances once per cast on both the Shop-spell path and the Ruby reducer branch; '
      + 'it is distinct from the `spellCast` meter, which only Shop-spell casts (and a Spellstone Ruby) advance and '
      + 'which Infernal Ink ("Whenever you cast a Shop Spell") still reads. The threshold is 9 (balance 9/23, '
      + 'was 12) and the rune pays once, then parks its x/9 counter at 9/9.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Balance batch 9/23, tranche 3 (rune costs and numbers), 2026-09-23', quote: 'Bubble Crown: 9 spells instead of 12. not shop spells, so rubies etc count' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_bubble_crown (meter anySpell, per 9); packages/sim/src/recruit.ts noteSpellForCountRunes (the anySpell advance) / advanceRuneThresholds; packages/sim/src/reducer.ts the Ruby play branch (calls noteSpellForCountRunes once per cast)' },
    ],
    contentIds: ['rune_bubble_crown'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then the rune read the `spellCast` meter, which a Ruby only advanced through '
      + 'Spellstone, so a Ruby-heavy run could cast a dozen Rubies and never move the Crown.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeBatchAug19.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  // ── Balance 9/23, tranche 5 — rune reworks, group B (summon / board / token runes; owner list 2026-09-23). ──
  {
    id: 'R-RUNE-06',
    title: 'Combat-summon rune triggers pay per summon, and their "permanently" carries back into the run',
    statement:
      'A rune whose text begins "When you summon a minion in combat" fires once per friendly body placed in combat '
      + '(a token, a Rise return and a resummon each count once, at the single summon chokepoint). Packcraft '
      + 'gives THAT body the current level (starting +2/+1) and then raises the level by the printed step; the grown '
      + 'level is written back to the run (`packcraftLevel`) so the next fight\'s first summon starts from it, and the '
      + 'rune badge prints the current grant. Reinvestment pulses on every friendly summon and pays the Shop '
      + '+3/+4 per summon (× copies held) ONCE at settle, on the permanent run-wide Shop channel. Beastial '
      + 'Swarm (R-AURA-03, 2026-09-28): on every friendly Beast death it gives all your Beasts the current per-death '
      + 'amount. In combat the living Beasts gain it on the spot, later Beast summons that fight inherit it, and NOTHING '
      + 'carries back; a Shop Beast death buffs the warband Beasts permanently. Avenge (2) (combat deaths) still raises '
      + 'the per-death amount permanently. The enemy side runs its own copy '
      + 'off its snapshot and only accumulates.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Balance batch 9/23, tranche 5 (rune reworks B), owner list 2026-09-23', quote: 'Packcraft → "When you summon a minion in combat, give it +2/+1 and improve this permanently." Reinvestment → "When you summon a minion in combat, buff minions in the shop +3/+4 permanently." Bestial Swarm → "Give your Beast Aura +2/+2 when a friendly Beast dies. Avenge (2): improve this."' },
      { kind: 'owner-chat', ref: 'Owner ask 2026-09-28 (supersedes the Beastial Swarm carry-back; see R-AURA-03)', quote: 'pack mentality - aka beastial swarm buff: this is a combat buff only, not a permanent buff to beast aura everywhere.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts summonMinion (Packcraft level + Reinvestment pulse), the Beastial Swarm death block (combat-only), carryBacksFor (packcraftLevel / beastialSwarmLevel); packages/sim/src/reducer.ts settle (packcraftLevel, grantTribeAura) + questCombatMods (packcraftLevel, runeReinvestment); packages/sim/src/state.ts PACKCRAFT_STEP / REINVESTMENT_PER_SUMMON; packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_packcraft', 'rune_reinvestment', 'rune_beastial_swarm'],
    currentBehaviour:
      'Conforms as of 2026-09-28. Until 2026-09-23 Packcraft was a flat +6/+6 on every combat summon and Reinvestment paid '
      + '+1/+1 per summon with one badge pulse at settle. Beastial Swarm carried its gain back into a run-wide Beast Aura '
      + 'from 2026-09-23 to 2026-09-28, when the owner retired the Beast Aura (R-AURA-03).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworksB0923.test.ts', 'packages/sim/src/runeBatch8.test.ts', 'packages/sim/src/beastBatchAug12.test.ts', 'packages/ui/src/tallyCoverage.test.ts', 'packages/sim/src/beastCombatOnly0928.test.ts'],
      lastVerifiedAt: '2026-09-28',
    },
  },
  {
    id: 'R-RUNE-07',
    title: 'Slaying banks kills across combats and pays every 5, with a live countdown',
    statement:
      'Slaying counts enemy kills (the Slaughter tally) across every combat of the run. Every '
      + 'SLAYING_KILLS (5) kills pays ONE minion of the board\'s most common type into hand at settle, the leftover '
      + 'kills carry to the next fight, and a fight that crosses the threshold twice pays twice. The badge prints the '
      + 'banked count as x/5 off the same constant the settle reads, so the number the player watches is the number '
      + 'the rune pays on.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Balance batch 9/23, tranche 5 (rune reworks B), owner list 2026-09-23', quote: 'Slaying → "when you kill 5 enemies get a minion of your most common type"' },
      { kind: 'code', ref: 'packages/sim/src/state.ts SLAYING_KILLS; packages/sim/src/reducer.ts settle (runeSlayingKills loop, grantTopTypeMinion); packages/ui/src/runeTally.ts rune_slaying' },
    ],
    contentIds: ['rune_slaying'],
    currentBehaviour: 'Conforms as of 2026-09-23. The threshold was 6 (owner change 2026-07-31) and lived as two separate literals, one in the settle and one in the badge.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworksB0923.test.ts', 'packages/sim/src/runes.test.ts', 'packages/ui/src/tallyCoverage.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-08',
    title: '"Get X. Repeat at Start of Turn" runes pay one copy on purchase and one more at every turn setup',
    statement:
      'A rune printed "Get X. Repeat at Start of Turn" hands over X the moment it is bought (the Runeforge opens '
      + 'partway through a shop turn, after that turn\'s setup has run) and then one more X at every turn setup for '
      + 'the rest of the run, one per copy held. Full Measure (Baby Gastrid), Open Appetite (Appetite Agent), the '
      + 'Unbroken Vein (Veinbreaker) and the Display Case (Market Tormentor) all '
      + 'follow it, each keeping its second half (the Attack grant, the any-type aim, both Choose One effects, the '
      + 'left-most Shop enchant). The Muckbroker\'s "Get a Muckslinger. Repeat every 2 turns" is the same shape on '
      + 'the 2-turn cadence: one now, then one every second turn setup, and so is the Deep since 2026-10-07 (a random '
      + 'Tier 7 minion; R-DEEP-EVERY-01). Copies copies at that same turn setup '
      + 'and is printed "Start of Turn".',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Balance batch 9/23, tranche 5 (rune reworks B), owner list 2026-09-23', quote: 'Full Measure → "Get a Baby Gastrid. Repeat at Start of Turn. Baby Gastrids also grant Attack this game." … Deep → "get a random T7 minion. Repeat at Start of Turn" … Muckbroker → "get a Muck Slinger. Repeat every 2 turns."' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the multi rewards: recurringGrant + the rune flag; the Muckbroker grant + everyTurns cadence); packages/sim/src/reducer.ts recurringGrant (immediate rune copy) / payDeep / the turn-setup grant loops' },
    ],
    contentIds: ['rune_full_measure', 'rune_open_appetite', 'rune_unbroken_vein', 'rune_display_case', 'rune_deep', 'rune_muckbroker', 'rune_copies'],
    currentBehaviour: 'Conforms as of 2026-09-23. Until then the four card-keyed runes granted their minion ONCE, the Deep paid nothing until the next turn, and the Muckbroker paid nothing for two turns.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworksB0923.test.ts', 'packages/sim/src/runeBatchAug20.test.ts', 'packages/sim/src/runeCardKeyed.test.ts', 'packages/sim/src/runeCardKeyed2.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-09',
    title: 'Rune reworks B: the board and token runes (Five Banners, Living Treasure, Gem Golem, Food Chain, Banquet Hall, Lassoing, Finality, Hatchery)',
    statement:
      'Five Banners is an END OF TURN grant: one friendly minion of each type gains +5/+4 (universal-'
      + 'tribe bodies always collect; every other body claims the first type nobody has claimed), once per copy held; '
      + 'its old Start-of-Combat flag is no longer authored but still resolves for pinned replays. Living '
      + 'Treasure gives every friendly Gemheart Golem REBIRTH (at the bell for the ones on board, at the summon for the '
      + 'ones that land mid-fight), so a grown Golem returns once with its full body. Gem Golem summons a '
      + 'real Gemheart Golem (its printed 1/1) carrying the dying Kobold\'s Rubies on top, with or without Rubies, and '
      + 'a dying Golem itself never chains another. Food Chain reads the left-most LIVING Demon\'s current '
      + 'stats when the side\'s first summon lands (no Start-of-Combat capture, so it left the Start-of-Combat rune '
      + 'pass). Banquet Hall: the turn\'s first buy, Shop-buffed or not, hands its current stats in full to 2 '
      + 'random other friendly board minions, once per turn. Lassoing hands over a Rope Wrangler and gives '
      + 'your minions +2/+2 whenever Lasso is cast in the shop by anyone. Finality summons 3 Warded Imps; Rune '
      + 'of the Hatchery gives combat summons +5/+5 and Taunt.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Balance batch 9/23, tranche 5 (rune reworks B), owner list 2026-09-23', quote: 'Five Banners → "End of Turn: give a minion of each type +5/+4" · Living Treasure → "Your Gemheart Golems gain Rebirth" · Gem Golem → "When a Kobold dies, summon a Gemheart Golem with its Rubies." · Food Chain → "the first minion you summon in combat gains the stats of your left-most Demon." · Banquet Hall → "the first minion you buy gives its stats to 2 random friendly minions." · Lassoing → "get a Rope Wrangler. When Lasso is cast, give your minions +2/+2." · Finality → "When your last minion dies, summon 3 Imps with Ward." · Hatchery → "minions summoned in combat have +5/+5 and Taunt."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts bannerRecipientsOf / FIVE_BANNERS_GRANT / recurringEotEffects / runRecurringEndOfTurn / applyOnBuy (Banquet Hall) / castSpell (Lassoing); packages/core/src/combat/simulate.ts summonMinion (Living Treasure RB, Food Chain read), the Living Treasure Start-of-Combat grant, the Gem Golem death block; packages/sim/src/reducer.ts questCombatMods (Hatchery +5/+5)' },
    ],
    contentIds: ['rune_five_banners', 'rune_living_treasure', 'rune_gem_golem', 'rune_food_chain', 'rune_banquet_hall', 'rune_lassoing', 'rune_finality', 'rune_hatchery'],
    currentBehaviour: 'Conforms as of 2026-09-23. Before: Five Banners was a Start-of-Combat +6/+6 flag; Living Treasure grafted an exact-copy Echo; the Gem Golem summoned a bare token with stats EQUAL to the Rubies, or nothing; the Food Chain captured the Demon at Start of Combat; the Banquet Hall dispersed the first Shop-buffed buy\'s bonus among one minion of each type; Lassoing cast Lasso at End of Turn; Finality summoned 7; the Hatchery gave +3/+3.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworksB0923.test.ts', 'packages/sim/src/runeDupStacking.test.ts', 'packages/sim/src/runeBatch7.test.ts', 'packages/sim/src/runeBatch11.test.ts', 'packages/sim/src/runeBatch4T4.test.ts', 'packages/sim/src/runeDuplication.test.ts', 'packages/sim/src/heroBatchAug22.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-10',
    title: 'A "when you trigger N Shouts" rune meter is ONE counter across shop and combat',
    statement:
      'A rune whose payout is metered on Shouts triggered (Chorus: 3 Shouts, a random Shop spell; '
      + 'Hoardcalling: 3 Shouts, a Hoardflame or a Dragonflame) keeps ONE tick across both halves of the turn. Shop Shout '
      + 'FIRES advance it at the reducer boundary; the fight receives the meter with its shop tick (`QuestCombatMods.shoutMeters`), '
      + 'every combat Shout fire (`battlecryTriggered`: re-fires, parting cries, Drakko repeats, Start-of-Combat Shouts included) '
      + 'advances the same tick, a trip pays at once through `playerHandGrants` (a random Shop spell from the run pool at or '
      + 'below the shop tier, never an Ale, or one of the named cards) and flies to hand in the replay, and the final tick is '
      + 'written back at settle so the next shop keeps counting from it. The settle also feeds every other Shout tracker with '
      + 'the combat count: the Shout quest objectives, Bane\'s Presence and the Author\'s Hand Shout half. A meter whose payout '
      + 'only a shop can deliver (the Merchant\'s Chorus\' this-turn Shop buff) stays a shop meter.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Balance batch 9/23, tranche 4 (rune reworks A)', quote: 'make sure this (and all trackers like this) work in combat too and carries count through both' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the battlecryTriggered subscription: shoutFires / shoutMeters, carried as playerShoutFires / playerShoutMeters); packages/sim/src/reducer.ts shoutMetersFor / questCombatMods / settleCombat (the write-back + the tracker feeds); packages/content/src/runes.ts rune_chorus, rune_hoardcalling' },
    ],
    contentIds: ['rune_chorus', 'rune_hoardcalling'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then the shout meter was shop-only: a combat Shout advanced nothing, and Hoardcalling was a per-turn first-Dragon-Shout freebie rather than a meter at all.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0923A.test.ts', 'packages/sim/src/docbot/combatModLane.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-11',
    title: 'Lorekeeping pays on EVERY targeted cast on a friendly minion',
    statement:
      'Lorekeeping ("When you cast a spell on a minion, give it an additional +3/+3") pays +3/+3 (per copy held) '
      + 'to the friendly minion a spell is cast ON, whatever the spell is: a Shop spell (a Clue or Tower Shield included), a Gift or a '
      + 'Ruby, including a Ruby that lands through Redirection, Distillation, Motherlode or the Lapidary. One site pays it '
      + '(`applyLorekeeping`), called from the Shop-spell cast, the Gift play and the Ruby landing (`fireOnRubyPlayed`). It pays '
      + 'per resolved cast, so a doubled cast pays twice. An untargeted spell, a spell cast on a Shop offer, and a Candle '
      + 'Conduit / Resonance stat BOUNCE (stats only, never a cast) pay nothing.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Balance batch 9/23, tranche 4 (rune reworks A)', quote: 'works with all spells, rubies, clues etc' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyLorekeeping / castSpell / fireOnRubyPlayed; packages/sim/src/reducer.ts (the Gift play branch)' },
    ],
    contentIds: ['rune_lorekeeping'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then only a Shop spell paid (+4/+4), and a Ruby or a Clue on a minion paid nothing.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0923A.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-12',
    title: 'Distillation casts a Shop-minion spell on BOTH your edge minions',
    statement:
      'Distillation ("Targeted spells cast on Shop minions also cast on your left and right-most minion") gives a '
      + 'spell or Ruby cast on a Shop offer a real extra cast on your LEFT-most AND your RIGHT-most board minion (per copy '
      + 'held), the same `castSpell` / Ruby-landing path, so each target\'s own watchers and Lorekeeping see it. A '
      + 'one-minion board is both ends and takes ONE extra cast, never two; an empty board takes none. The offer still takes '
      + 'its own cast.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Balance batch 9/23, tranche 4 (rune reworks A)', quote: 'targeted spells cast on shop minions cast on your left and right-most minion too' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts distillationEdges; packages/sim/src/reducer.ts (the Shop-offer spell branch and the Ruby-on-offer branch)' },
    ],
    contentIds: ['rune_distillation'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Until then only the left-most minion took the extra cast.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0923A.test.ts', 'packages/sim/src/fourRunes.test.ts', 'packages/sim/src/bounceFx.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-13',
    title: 'A Spellstone Ruby fires every per-cast Shop-spell rune',
    statement:
      'With Spellstone ("Rubies you cast from hand count as Shop spells"), every resolved cast of a Ruby the player casts from hand (R-SPELLSTONE-01) reaches the whole '
      + 'Shop-spell trigger surface: the cast counters and `spellCast` thresholds, the board\'s `spellCast` watchers, spell '
      + 'power on the Ruby\'s stats, AND the '
      + 'per-cast Shop-spell runes (Summoning, Might, Kindling, the Flagship, Scales), which live in ONE function '
      + '(`fireShopSpellCastRunes`) called by both the Shop-spell cast and the Spellstone Ruby count. Runic Hoard '
      + 'pays on Shop spells only since the planner balance of 2026-12-01, so a Ruby pays it only as a Spellstone Shop spell.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Balance batch 9/23, tranche 4 (rune reworks A)', quote: 'make sure that this works across all shop spell based triggers. this is important' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-01 (player report: Spellstone with Earthbreaker counts differ by Ruby source)', quote: 'make it hand-cast only, blazer stops counting' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireShopSpellCastRunes / countRubyAsShopSpell / castSpell; packages/sim/src/reducer.ts (the hand-Ruby branch, the one caller of countRubyAsShopSpell)' },
    ],
    contentIds: ['rune_spellstone'],
    currentBehaviour:
      'Conforms as of 2026-09-23 for the trigger surface. Until then a Spellstone Ruby reached the counters and the board watchers but none of the per-cast runes (a Flagship / Kindling / Scales / Summoning / Might holder got nothing from a Ruby). NARROWED 2026-12-01 (R-SPELLSTONE-01): the surface is reached by hand-cast Rubies only. From 2026-07-31 until then a combat Ruby also fired the combat spell-cast trigger (Enchantment paid on a combat Ruby); it no longer does.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0923A.test.ts', 'packages/sim/src/spellstoneRubySynergy.test.ts', 'packages/sim/src/spellstoneCardCastRubies.test.ts'],
      lastVerifiedAt: '2026-12-01',
    },
  },
  {
    id: 'R-RUNE-14',
    title: 'Combat Prowess replays every rune / quest Start-of-Combat block, Held Strength included; Thrift discounts every stat granter',
    statement:
      'Every run-level Start-of-Combat block `simulate()` fires from a rune, quest or hero flag has an End-of-Turn shop '
      + 'replay under Combat Prowess (`socRuneReplaysOf`), or a documented combat-only reason (an enemy-facing or '
      + 'combat-bank effect: Weaken, the Food Chain, the Crucible, Empty Graves). Held Strength ("Start of Combat: give '
      + 'your left and right-most minions the stats of the left-most minion card in your hand") replays: the board\'s two ends '
      + 'gain the held card\'s live stats, permanently, per copy held; the card stays in hand; no held minion means nothing. '
      + 'Thrift discounts every Shop spell that grants stats in any way: the `spellBuff*` family plus the extras the '
      + 'empirical sweep found (Great Pot, Perfect Vision, Ruby Excavation, Ruby Transfer, Cupcakes).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Balance batch 9/23, tranche 4 (rune reworks A)', quote: 'make sure this works with all runes/minions' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts socRuneReplaysOf (rune_held_strength) / STAT_SPELL_EXTRAS / isStatSpell; packages/core/src/combat/simulate.ts (the rmods.* Start-of-Combat section)' },
    ],
    contentIds: ['rune_combat_prowess', 'rune_held_strength', 'rune_thrift'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Held Strength was reworked into a Start-of-Combat grant on 2026-08-27, a week after the replay list was built, and never joined it; the five Thrift extras were undiscounted.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0923A.test.ts', 'packages/sim/src/runeThrift.test.ts', 'packages/sim/src/socDispatch.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-15',
    title: 'A "cast a random stat-granting spell" effect draws from ONE category that includes targeted spells, aimed at a random legal friendly minion',
    statement:
      'The stat-granting spell category (`isStatGrantingSpell`) is the one pool every "cast a random stat-granting '
      + 'Shop spell" effect reads (Gilded Ledger). It holds every drawable Shop spell whose cast GIVES '
      + 'your minions stats IMMEDIATELY: board-wide buffs (Growth, Might of Aeon, Great Pot, Waking Rift, '
      + 'Dragonflame), TARGETED stat spells (Bulwark, Lantern Light, Crest of the Climb, Spirit Fire, Shatter, Patch '
      + 'Job, Front to Back, Hoardflame, Blessing, Flutter, Beefy) and the stat Ales (Champion\'s, Defensive, '
      + 'Bloody). A spell that redistributes, swaps or sets existing stats is a utility, not a grant, and is OUT: '
      + 'Common Ground (averaging), Turnabout, Perfect Vision. The shop-buff spells (Apples, Staff of Guel, '
      + 'Facetwright\'s Choice, Veinstorm, Picnic) are OUT pending an owner ruling; Thrift still discounts '
      + 'them and Common Ground. A targeted pick is cast through the shared '
      + 'no-aim cast (`castSpellWithoutAim`): a Choose One takes one seeded-random branch, and the spell lands on a '
      + 'seeded-random friendly minion the player\'s aim could have chosen (the spell\'s tribe restriction honoured, '
      + 'never a shop offer). With no legal target it FIZZLES: nothing '
      + 'resolves and no cast is counted. Every pick comes from the run cursor, so a replay repeats it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-23 (Gilded Ledger at Tier 1 had nothing to cast)', quote: "no this is wrong and needs to fixed for all 'stat granting spells' texts etc. all targeted spells should be castable and fit this category, just with random targets chosen. the shop based ones i'm iffy on. but definitely targeted and board wide stat buff spells" },
      { kind: 'owner-chat', ref: 'PR #1670 review, 2026-09-23 (Common Ground out)', quote: "common ground should not be in the grouping, that's a combat related buff. it should only be stat granting spells that give stats immediately basically. i think common ground is the only one in the list that's wrong, that's more a utility thing." },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts isStatGrantingSpell / castSpellWithoutAim / pickRandomSpellTarget; payRuneThreshold castStatSpell' },
      { kind: 'test', ref: 'packages/sim/src/statSpellCategory.test.ts' },
    ],
    contentIds: ['rune_gilded_ledger'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Before, the Ledger filtered out every targeted spell and every Ale, so in Set 2 it '
      + 'could cast only Growth, Might of Aeon, Dragonflame and Waking Rift, and at Tier 1 it had nothing at all.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/statSpellCategory.test.ts', 'packages/sim/src/runeBatchAug20.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-RUNE-16',
    title: 'Spellhide\'s Start-of-Combat re-cast finds its Beast by the RUN uid (combat `sourceUid`), through the real pipeline',
    statement:
      'Spellhide ("The first stat-granting Shop spell you cast on a Beast each turn is cast on it again at Start '
      + 'of Combat") records `{ spellId, uid }` with the RUN board card\'s uid. Combat bodies get fresh uids (`m0`, `m1`, ...) '
      + 'and carry the run uid on `sourceUid`, so the Start-of-Combat re-cast matches the Beast by `sourceUid` (with the '
      + 'combat `uid` only as a fallback for a hand-built side). Through the reducer bridge (buy the rune, cast on a Beast, '
      + 'face the fight) the rune fires once and the recorded spell lands on that Beast again; only the turn\'s first such '
      + 'cast is recorded. Any lookup of a run-side uid carried into combat must go through `sourceUid`.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (Rune of Spellhide never finds its Beast)', quote: 'Fix Rune of Spellhide never finding its Beast in combat.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (RUNE OF SPELLHIDE, the Start-of-Combat pass); packages/sim/src/recruit.ts spellhidePending; packages/sim/src/reducer.ts combat side `spellhide` + `sourceUid: b.uid`' },
      { kind: 'test', ref: 'packages/sim/src/spellhideCombatUid.test.ts' },
    ],
    contentIds: ['rune_spellhide'],
    currentBehaviour:
      'Conforms as of 2026-09-24. Before, the lookup matched the combat `uid` against the run uid, so through the real '
      + 'bridge the Beast was never found and the re-cast was silently skipped (the Doc Bot carry-over scan had flagged it '
      + 'needs-triage on 2026-08-26). The rune is archived (2026-08-12) and lives on only in saved runs that hold it.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/spellhideCombatUid.test.ts', 'packages/sim/src/docbot/carryOver.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-RUNE-17',
    title: 'Spare Forge / Runic Passage grant a random rune from the run\'s OWN pinned set only, never an archived rune',
    statement:
      'The hero-quest rune grant (`grantRune`: Spare Forge a Basic, Runic Passage an Epic) draws from the rarity\'s live '
      + 'pool (`RUNES` / `EPIC_RUNES`, so archived runes never come up) filtered to runes offered in the run\'s PINNED set: '
      + 'a rune with no `sets` field counts as every set, otherwise its `sets` must include `setIdOf(state)`. The set comes '
      + 'from the run\'s own `setId`, never the live `activeSet()`, so flipping the live set never changes an in-flight or '
      + 'replayed run. Owned runes are skipped, the draw uses the run\'s seeded RNG, and an empty pool is a no-op. The tribe '
      + 'gate the Runeforge applies is NOT applied here (the ruling names the set only).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (owner rulings: Spare Forge drew from every set)', quote: 'limit to the runs own set only' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts applyQuestReward case \'grantRune\' (the `setIdOf` filter)' },
      { kind: 'test', ref: 'packages/sim/src/ownerRulings0924.test.ts' },
    ],
    contentIds: ['hq_spare_forge', 'hq_runic_passage'],
    currentBehaviour:
      'Conforms as of 2026-09-24. Before, the grant drew from the whole rarity list, so a Set 3 run could be handed a '
      + 'Set-2-only Ruby or Ale rune. The draw order is unchanged apart from the filter, so a same-seed grant can now land a '
      + 'different rune; a recorded run keeps the rune it was handed (`ownedRunes` is stored, replays never re-draw).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/ownerRulings0924.test.ts', 'packages/sim/src/heroQuests.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-RUNE-18',
    title: 'The Runeforge entrance waits for the return wipe, plays each sound cue once, and never hides a tablet or its cost coin',
    statement:
      'The Runeforge opening sequence (the tablets dropping in, dust, glow sweep, Epic flare) is presentation only and '
      + 'follows these rules. It never starts before the return-to-shop wipe has fully ended (the forge mounts only once '
      + 'the wipe is idle) plus the post-wipe pad set in the tuner. Nothing shows or sounds inside the pad. Its beats are timed '
      + 'from when the animations really start, so no cue runs ahead of the visuals. Each sound cue plays at most once per '
      + 'tablet per opening (the glow sweep sound once per forge by default), never looped. A re-render or a later '
      + 'remount never replays it. Every tablet in the offer (a real forge offers four) is clickable the moment it lands, '
      + 'and any press skips to the settled state. At rest the layout is identical to the plain forge. Each tablet, cost '
      + 'coin included, stacks above its left neighbour in every frame, and the Re-roll hover bubble draws above the tablets.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (Runeforge entrance, owner test in a real game)', quote: 'make sure the runeforge opening is delayed enough to not trigger until the player has fully come back from combat and the screen wipe has ended' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-24 (Runeforge entrance)', quote: 'fix this so the coin never falls behind the frame thing here' },
      { kind: 'code', ref: 'packages/ui/src/runeforgeEntrance/entrance.ts (the clock + cue dedupe); RuneforgeDialog.tsx (the openings registry, `--rfe-z`); runeforgeEntrance.css' },
      { kind: 'test', ref: 'packages/ui/src/runeforgeEntrance/RuneforgeDialog.test.tsx' },
    ],
    contentIds: [],
    currentBehaviour:
      'Conforms as of 2026-09-24. The first cut started its timers before the first painted frame, so on a slow commit '
      + 'the landing thuds ran ahead of the tablets and bunched together. A remount mid-play also restarted the whole '
      + 'sequence and its sounds, and the cost coin of a dropping tablet could fall under the glow of its neighbour.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/runeforgeEntrance/RuneforgeDialog.test.tsx', 'packages/ui/src/runeforgeEntrance/runeforgeEntranceConfig.test.ts'],
      lastVerifiedAt: '2026-09-24',
    },
  },
  {
    id: 'R-RUNEFORGE-BREAK-01',
    title: 'The Runeforge breaks up through the board, and picking a rune puts the board back together',
    statement:
      'The Runeforge and the Epic Runeforge open on the live board: it cracks from below, breaks, and the runes rise out of the light and cool. '
      + 'The minions slide away under the rim first. There is no skip. Taking a rune buys it at once; its card turns into one mote of light in the rune\'s own colour, which flies into the rune\'s slot, '
      + 'and the rune\'s badge shows its picture on that hit. The hit wakes the two crystals on the rim, the stones float back level and settle, and the minions return. '
      + 'Inspect the board rebuilds the board with nothing over it and Back to the runes breaks it again; both are free and can be repeated. A re-roll flips the cards over in place. '
      + 'Nothing the rune opens (a Discover) shows, and in a game with its own clock the Shop timer does not run, until the minions are back. A shared Versus or Duos clock keeps running. '
      + 'Everything fades; nothing is swapped on one frame. The minions stand over the scene for as long as any of it shows, so they never blink out and back as it opens, closes or peeks. '
      + 'A re-roll starts to turn on the press, and a new rune is never seen before its card has turned. '
      + 'Inspect the board and Back to the runes each take about half a second. While the runes are up the scenery and the hand are a little blurred; the game board, its fittings, the heroes and their numbers stay sharp. '
      + 'Nothing is cut in half: a card\'s light runs behind its price, the pills stand clear of the clock\'s bar, the light along the rim follows the Freeze gem, and the Tier up price, which hangs over the hole, fades out. '
      + 'While the runes are up the Gold counter darkens with the rest of the background; only the clock stays lit. Re-roll, gold like the Gold counter\'s coin, and Inspect the board, navy, are the same size and sit side by side under "Choose one rune to keep", centred; once the re-roll is spent, Inspect takes the middle. Back to the runes stands beside the clock, so it never covers the hand you are looking at. On a screen with no room below the title (a phone) both pills stand either side of the clock. '
      + 'The runes are drawn at the screen\'s own pixels, so their words are as sharp as the page\'s. With reduced motion, or on a machine that cannot draw it in time, the plain forge opens instead with the same choices.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, on concept round 11 (Breakthrough)', quote: 'okay build it' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-29, playing the build', quote: 'minions come back after selection bit then flash back in at the tail end of the animation. they also flash quickly at the beginning' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, on the pick', quote: 'turn the circle into a mote when it condenses instead of it being the rune art that sits and flies over' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, on the rebuild', quote: 'can you make them slightly more like magical platform style float/dropping a bit instead of wobbling around so much and smooth out the transitions on the end a bit' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-30, with four screenshots of the forge', quote: 'some visual bugs here and unclean cuts. also looks somewhat blurry to me?' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-30, on the peek', quote: 'we need to speed up the inspect/back to runes animation too, it\'s way too slow' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-12-30, on the background', quote: 'the background should be a bit blurred, but not the game board' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-31, on a screenshot with arrows from the two pills to under the title', quote: 'i want to move these buttons to below' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-31, on the first build', quote: 'lower them a little and  make the buttons both wider and the same size. make reroll a gold color instead of navy. use the gold coin as reference.' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-31, on the second build', quote: 'can you make sure the new gold coin is also darkened like the rist of the background?' },
      { kind: 'code', ref: 'packages/ui/src/runeforgeBreak/ (scene.ts, stage.ts, timing.ts, useForgeBreak.ts); packages/ui/src/Recruit.tsx (RuneforgeOverlay, forgeBusy); packages/ui/src/replay/replayPlayer.ts' },
    ],
    contentIds: [],
    currentBehaviour:
      'From 2026-12-29 (feat/runeforge-breakthrough). The Shop timer waiting for the minions is Claude\'s reading of the owner\'s rule that the clock waits while the forge is open. '
      + 'R-RUNE-18 still describes the plain forge. The sounds are the owner\'s own mix, one clip a moment, the same for both forges. '
      + 'From 2026-12-30: the peek takes 480 ms and the way back 560 (were 1350 and 1590), its clips fading out as the board stops; which parts count as background (scenery and hand) is Claude\'s reading. The test pins the numbers, the notch and the wiring; the drawing itself was checked by eye. '
      + 'From 2026-12-31: the pills are under the title. Keeping Back to the runes and a phone\'s pills by the clock, and centring a lone Inspect, are Claude\'s readings.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeforgeBreak/runeforgeBreak.test.ts'], lastVerifiedAt: '2026-12-31' },
  },
  {
    id: 'R-RUNE-19',
    title: 'Action is the REPEAT form: 3 random friendly minions +2/+2, once, then once more per card played, each its own tick',
    statement:
      'Action reads "End of Turn: give 3 random friendly minions +2/+2. Repeat for every card played this turn" and '
      + 'resolves by R-REPEAT-01: the base tick lands once, then once more for every card played this turn, 1 + count ticks, '
      + 'each its own state delta, root trigger and beat. Each tick picks 3 DISTINCT friendly minions at random, re-rolled '
      + 'per tick off the run cursor; with fewer than 3 on the board every one of them gets the tick. A turn with nothing '
      + 'played still pays the base once. The commit, the End-of-Turn projection and the beat list read one tick count '
      + '(`recurringTickCount`), and a replay of your recurring End-of-Turn effects runs every tick. The badge shows the '
      + 'live tick count (×N).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune changes 2026-09-25 (Set 3 rune list)', quote: 'Rune of Action: "End of Turn: Give 3 random minions +2/+2. Repeat for every card played this turn."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts runRecurringEndOfTurn (runeAction) + recurringTickCount + the per-tick loops in applyEndOfTurn / projectEndOfTurnSteps / questEndOfTurnBeats; packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_action'],
    cardText: '**End of Turn:** give **3 random friendly minions +2/+2**. Repeat for every card played this turn.',
    currentBehaviour:
      'Conforms (built with the change, 2026-09-25). Before, the rune gave your three LEFT-MOST minions +1/+1 per card played, '
      + 'with no base tick, inside one End-of-Turn beat.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0925.test.ts', 'packages/sim/src/runes.test.ts', 'packages/ui/src/choreo/socEotTendrils.test.ts', 'packages/ui/src/tallyCoverage.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-20',
    title: 'Bulk Order pays 4 random friendly minions +4/+4 per 10 Gold spent, banking the remainder across spends and turns',
    statement:
      'Bulk Order reads "Every 10 Gold you spend, give 4 random friendly minions +4/+4". Gold spent feeds one running '
      + 'counter that never resets at the turn boundary. Every time it reaches 10 it pays once and keeps the remainder, so a '
      + 'single 20-Gold spend pays twice. Each payout picks 4 distinct friendly minions at random, or all of them when fewer '
      + 'are on the board. The badge shows the countdown to the next payout (x/10g).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune changes 2026-09-25 (Set 3 rune list)', quote: 'Rune of Bulk Order: "When you spend 10 gold, give 4 friendly minions +4/+4."' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_scale (runeScale count 4, +4/+4, per 10); packages/sim/src/reducer.ts spendGold (the runeScale meter); packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_scale'],
    cardText: 'Every **10 Gold** spent, give **4 random friendly minions +4/+4**.',
    currentBehaviour: 'Conforms (built with the change, 2026-09-25). Before, it paid 3 random allies +3/+3 per 5 Gold.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0925.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-21',
    title: 'Bargain Bin fills its refresh with Shout minions only',
    statement:
      'Bargain Bin reads "Your first Refresh each turn fills the Shop with Shout minions that cost 1 Gold. They sell '
      + 'for 0 Gold". The binned row draws only minions with a Shout from the run pool at the Tavern tier or below (never a '
      + 'spell, a Ruby or the Starform). When no Shout minion is reachable the refresh stays an ordinary one and the rune use '
      + 'for the turn is not spent. One binned refresh per turn per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune changes 2026-09-25 (Set 3 rune list)', quote: 'Rune of the Bargain Bin: "the refresh should only include SHOUT minions. edit the description to match"' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts bargainBinPool + fillBargainBin + the refresh gate' },
    ],
    contentIds: ['rune_bargain_bin'],
    cardText: 'Your first **Refresh** each turn fills the Shop with **Shout** minions that cost **1 Gold**. They sell for **0 Gold**.',
    currentBehaviour: 'Conforms (built with the change, 2026-09-25). Before, the binned row drew any minion at your tier.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeReworks0925.test.ts', 'packages/sim/src/runeMinionBatchAug11.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-22',
    title: "Set 3 runes take the tribe and rarity of the owner's Set 3 rune list: listed under a tribe = gated to it, Neutral = no gate",
    statement:
      "The owner's Set 3 rune list groups every Set 3 rune by tribe (Kobold, Dwarf, Undead, Spirit, Celestial, Neutral) and "
      + 'by Basic / Epic, and the game matches it. A rune listed under a tribe carries that tribe gate, so the Runeforge '
      + 'offers it only when that tribe is in the run, in every set. A rune listed under Neutral carries no gate and is '
      + 'offered whatever tribes rolled. A rune listed Basic lives in the Basic pool (RUNES), one listed Epic in the Epic '
      + "pool (EPIC_RUNES). Rulings of 2026-09-25: Seller's Market is Dwarf; Spearline is Undead; Dream Mirror, Open Hand, "
      + 'Waking Reserve and Waking Dreams are Spirit; Lazarus is Neutral (its Undead gate removed, although it grants an '
      + 'Undead body); Soul Script keeps both Undead and Celestial (the one allowed extra tribe); Engraving Gems is Basic '
      + '(moved from the Epic pool, cost unchanged at 2).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-25 (Set 3 rune list follow-up)', quote: `see here in this list how spearline and waking dreams are not "neutral" tagged and are tagged to tribes? can you make sure we're aligned on tribe orientation of set 3 runes` },
      { kind: 'owner-handoff', ref: "Owner rulings 2026-09-25: tag Seller's Market Dwarf, Spearline Undead, the four hand runes Spirit; Lazarus Neutral; Soul Script keeps both tribes; Engraving Gems Basic" },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the `tribes` gates; Engraving Gems moved into RUNES); packages/sim/src/reducer.ts runeforgePool (the tribe filter)' },
    ],
    contentIds: ['rune_sellers_market', 'rune_spearline', 'rune_dream_mirror', 'rune_open_hand', 'rune_waking_reserve', 'rune_waking_dreams', 'rune_lazarus', 'rune_soul_script', 'rune_engraving_gems'],
    currentBehaviour:
      "Conforms (2026-09-25). Before, the first list pass (#1719) set Set 3 membership only: six tribe-listed runes were "
      + 'untribed, Lazarus was Undead-gated, and Engraving Gems was Epic.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneList.test.ts', 'packages/sim/src/tribeGate.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-23',
    title: 'Gemmed Decisions: every Choose One card played gets a Ruby',
    statement:
      "After you play a Choose One card (a minion or a spell), you get a Ruby at the run's current Ruby strength, "
      + 'once the chosen branch (or both) has resolved. One Ruby per copy held. A card that is not a Choose One pays '
      + 'nothing. Choose One cards are played in the Shop, so the rune acts in the Shop.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Gemmed Decisions (3): "After you play a Choose One card, get a Ruby."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyChooseOnePlayed (the one Choose One resolution hook, minion and spell)' },
    ],
    contentIds: ['rune_gemmed_decisions'],
    cardText: 'After you play a **Choose One** card, get a **Ruby**.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-24',
    title: 'Echoing Kobolds grafts "Echo: get a Ruby" on every friendly Kobold, now and later, one Ruby even when Gilded',
    statement:
      'Every friendly Kobold (All-types bodies included) carries "Echo: get a Ruby": the ones on the board and in '
      + 'hand when the rune is taken, every Kobold that arrives later, and every Kobold summoned in combat. It is a '
      + 'real Echo, so it fires wherever a death or a triggered Echo fires it (combat, a Shop destroy) and the Echo '
      + 'multipliers apply. A combat Ruby reaches the hand through the Ruby carry-back, minted at settle at the live '
      + 'Ruby strength. A Gilded Kobold gets the same single Ruby (the granted Echo is not its own, so gilding does '
      + 'not double it). One Ruby per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Echoing Kobolds (3): "Give your Kobolds Echo: Get a Ruby." It applies to ALL friendly Kobolds, now and later.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyRuneGrafts (deathrattleGetRubies graft, fixed); packages/core/src/combat/simulate.ts graftBatch3Runes (combat summons); packages/core/src/effects/arena.ts deathrattleGetRubies' },
    ],
    contentIds: ['rune_echoing_kobolds'],
    cardText: 'Give your **Kobolds** "**Echo:** get a **Ruby**."',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-25',
    title: 'Red Storm: a Veinstorm on pickup; every Veinstorm cast also casts a Ruby on 2 friendly Kobolds',
    statement:
      'Taking the rune gets you a Veinstorm. From then on every Veinstorm cast, whoever casts it and however many '
      + 'times it repeats, also casts a Ruby on 2 random friendly Kobolds (distinct; one when only one Kobold is out; '
      + 'nothing with none). One pair per copy held. Veinstorm has no combat cast, so this pays in the Shop and at End '
      + 'of Turn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of the Red Storm (4): "Get a Veinstorm. Veinstorms also cast a Ruby on 2 friendly Kobolds."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts castSpell (the Veinstorm rider) + rubyOnRandomKobolds; packages/sim/src/reducer.ts runeRedStorm grant' },
    ],
    contentIds: ['rune_red_storm'],
    cardText: 'Get a **Veinstorm**. **Veinstorms** also cast a **Ruby** on **2** friendly **Kobolds**.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-26',
    title: 'Rubywire: a Shop spell cast by anyone, in any phase, casts a Ruby on 2 friendly Kobolds',
    statement:
      "Whenever a Shop spell is cast (the R-SHOPSPELL-01 definition: a spell from the set's Shop-spell pool, Dwarven "
      + 'Ales included, plus the card-minted Tower Shield and Clue; never a Ruby, a Gift, or a token spell), a Ruby is cast on 2 random friendly '
      + 'Kobolds. Any caster counts (the player from hand, a minion, a rune, a repeat) in the Shop, at End of Turn and '
      + 'in combat. One pair per copy held. A combat Ruby is temporary unless something makes it permanent.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Rubywire (4): "When you cast a Shop Spell, cast a Ruby on 2 friendly Kobolds."' },
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: '"Shop Spell" means the Shop-spell pool definition used by Goldilox. Any source, any phase.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts noteSpellCast (isShopPoolSpell); packages/core/src/combat/simulate.ts spellResolved' },
    ],
    contentIds: ['rune_rubywire'],
    cardText: 'When you cast a **Shop Spell**, cast a **Ruby** on **2** friendly **Kobolds**.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-27',
    title: 'Choices: the first Choose One card each turn gains both effects, re-armed every Shop turn',
    statement:
      'Your first Choose One card each turn resolves both branches with no prompt. It is the Prismatic Pick '
      + 'mechanism: a Choose-Both charge armed at every turn setup (after the per-turn clear) and one on the turn the '
      + 'rune is taken; the charge is spent by the card that uses it and an unspent charge does not carry into the '
      + 'next turn. One charge per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Owner ruling: FIRST EACH TURN, resetting every Shop turn, the same mechanism as Prismatic Pick\'s "next Choose One this turn".' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts turn setup (chooseBothCharges) + runeChoices; packages/sim/src/recruit.ts chooseBothActive / spendChooseBothCharge' },
    ],
    contentIds: ['rune_choices'],
    cardText: 'Your first **Choose One** card each turn gains **both** effects.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-28',
    title: 'Combatative Rubies: every 3rd friendly attack, on a running meter, casts a permanent Ruby on 2 friendly Kobolds',
    statement:
      'Friendly attacks in combat feed one running meter that carries across fights. Every 3rd attack casts a '
      + 'PERMANENT Ruby (it carries back to the run board) on 2 random friendly Kobolds. The progress left at the end '
      + 'of a fight carries into the next, and the badge shows the countdown (x/3). One pair per copy held. There are '
      + 'no attacks in the Shop, so the rune acts in combat.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Combatative Rubies (3): "When 3 allies attack, cast a permanent Ruby on 2 friendly Kobolds."' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (after the attack tally, combatativeTick); packages/sim/src/reducer.ts settle (runeCombatativeTick); packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_combatative_rubies'],
    cardText: 'When **3** allies attack, cast a **permanent Ruby** on **2** friendly **Kobolds**.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-29',
    title: 'Body Counting: every 6th friendly death, Shop or combat, gets a random Undead at or below your tier',
    statement:
      'Friendly deaths feed one running meter shared by combat and the Shop. A Shop destroy, a Shop devour and a '
      + 'Shop damage death count; a sale is not a death and never counts. Every 6th death (8th before the 2026-09-27 reprice) gets a random Undead minion '
      + "from the run's pool at or below your Tavern tier (in combat it reaches the hand after the fight). The "
      + 'progress carries across fights and turns, and the badge shows the countdown (x/6). It is not an Avenge, so '
      + 'Fury does not double it. One Undead per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Body Counting (3): "When 8 friendly minions die, get a random Undead minion." A running counter across fights and Shop.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireOnFriendDeath (the Shop deaths); packages/core/src/combat/simulate.ts the avenge-bus handler; packages/sim/src/reducer.ts settle (runeBodyCountTick)' },
    ],
    contentIds: ['rune_body_counting'],
    cardText: 'When **6** friendly minions die, get a random **Undead** minion.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25; threshold 8 -> 6 by the owner-approved reprice, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-30',
    title: 'Storming Veins: a Veinstorm on pickup; a Veinstorm cast from hand casts 3 times in total',
    statement:
      'Taking the rune gets you a Veinstorm. A Veinstorm cast FROM HAND casts 2 additional times (3 in total), added '
      + 'like every "additional time" source and stacking with the other from-hand multipliers. A Veinstorm cast by a '
      + 'minion, a rune or an Equipment resolves once (R-MULT-06). +2 casts per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Storming Veins (4): "Get a Veinstorm. Veinstorms cast 2 additional times from hand."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts spellCastsWithout + runeExtraCasts (rune_storming_veins); packages/sim/src/reducer.ts runeStormingVeins' },
    ],
    contentIds: ['rune_storming_veins'],
    cardText: 'Get a **Veinstorm**. **Veinstorms** cast **2 additional** times from hand.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-31',
    title: 'Sold Choices: selling a Choose One minion repeats the option it chose when played',
    statement:
      'Selling a Choose One minion from the board repeats the option it chose when it was played, at its own gilding '
      + '(a Gilded body repeats its Gilded branch). A body that resolved both branches repeats both. A branch that '
      + 'aims lands on a random other friendly minion. A Choose One minion that reached the board without choosing '
      + '(summoned or Discovered onto it) does nothing when sold. Minions only.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Owner ruling: selling repeats THE OPTION THAT WAS CHOSEN when the card was played. Minions only.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireSoldChoice; packages/sim/src/reducer.ts sell (before the body leaves) + chosenBoth' },
    ],
    contentIds: ['rune_sold_choices'],
    cardText: 'Your **Choose One** cards trigger their effect when sold as well.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-32',
    title: 'Aggressive Golems: every Gemheart Golem has "Rally: give this minion\'s Attack to the minion to the right"',
    statement:
      'Every friendly Gemheart Golem (on the board, in hand, arriving later, or summoned in combat) gains the Rally '
      + 'keyword and "give this minion\'s Attack to the minion to the right". When it attacks, the next living friendly '
      + "minion to its right gains Attack equal to the Golem's current Attack; with nothing to its right nothing "
      + 'happens. A Shop Rally replay fires it too, and a Shop gain is permanent. It fires once however the Golem is '
      + 'gilded.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Aggressive Golems (5): "Your Gemheart Golems gain Rally: Give this minion\'s Attack to the minion to the right."' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyRuneGrafts (rallyGiveAttackToRight + RL); packages/core/src/combat/simulate.ts graftBatch3Runes; packages/core/src/effects/arena.ts rallyGiveAttackToRight' },
    ],
    contentIds: ['rune_aggressive_golems'],
    cardText: 'Your **Gemheart Golems** gain "**Rally:** give this minion\'s Attack to the minion to the right."',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-RUNE-33',
    title: 'Ruptured Rubies: every Ruby cast in combat bounces twice after it lands',
    statement:
      "Every Ruby cast in combat, from any source, bounces twice after it lands: each bounce carries the Ruby's "
      + 'stats to a random other living friendly minion (the R-RUBY-02 hop: stats only, and a hop never bounces again) '
      + "and keeps the landing's permanence. Two more bounces per copy held. Rubies cast in the Shop are unaffected.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner rune batch 2026-09-25 (Set 3 rune batch 3)', quote: 'Rune of Ruptured Rubies (6): "Your Rubies cast in combat bounce twice."' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts playRubyOn (the one combat Ruby primitive) via ctx.rubyRuptureBouncesFor' },
    ],
    contentIds: ['rune_ruptured_rubies'],
    cardText: 'Your **Rubies** cast in combat bounce **twice**.',
    currentBehaviour: 'Conforms (built with the rune, 2026-09-25).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RunesBatch3.test.ts', 'packages/core/src/combat/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 0: cuts, restores, re-tags, reprices, rename. ──
  {
    id: 'R-SET3RUNE-01',
    title: 'Set 3 rune design pass: ten runes cut from Set 3 only, never archived',
    statement:
      'Rubywire, Living Magic, Recurrence, the Astral Draft, Refrain, the Hunting Bell, Sylus, the Pair, Quick Release and Grave Refreshment are no longer offered in Set 3. Each keeps every other set it was in and still resolves by id (saves and replays); a Set-3-only one is offered in no set. The Golden Splinter and the Deep Feast stay in Set 3.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)', quote: 'Cuts: cut 10 of the 12. KEEP The Golden Splinter and The Deep Feast in Set 3. The other 10 cuts proceed: Set 3 only, keep other sets, never archive.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the rune defs: sets / tribes / cost / name / text)' },
    ],
    contentIds: ['rune_rubywire', 'rune_living_magic', 'rune_recurrence', 'rune_astral_draft', 'rune_refrain', 'rune_hunting_bell', 'rune_sylus', 'rune_pair', 'rune_quick_release', 'rune_grave_refreshment', 'rune_golden_splinter', 'rune_deep_feast'],
    cardText: 'Pair: Get a random **Tier 5** minion and a random **Tier 4** minion. (One of the ten cut from Set 3.)',
    currentBehaviour: 'Conforms (built with the tranche, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneDesignT0.test.ts', 'packages/sim/src/set3RuneList.test.ts'],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-02',
    title: 'Set 3 rune design pass: five runes restored to Set 3',
    statement:
      "The Open Constellation, the Festival Circuit, the Five Banners, the Strange Caravan and the Wishbone are offered in Set 3 again. The Festival Circuit is the first Set 3 hybrid rune, gated to Spirit and Celestial. The Five Banners and the Strange Caravan read the run's own tribes, so they work with Set 3's five.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)', quote: 'All 5 restores.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the rune defs: sets / tribes / cost / name / text)' },
    ],
    contentIds: ['rune_open_constellation', 'rune_festival_circuit', 'rune_five_banners', 'rune_strange_caravan', 'rune_wishbone'],
    cardText: 'Strange Caravan: **Start of Turn:** get a random minion from a type you **do not control**.',
    currentBehaviour: 'Conforms (built with the tranche, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneDesignT0.test.ts', 'packages/sim/src/set3RuneList.test.ts'],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-03',
    title: 'Set 3 rune design pass: five runes re-tagged from Neutral to a tribe',
    statement:
      'Living Treasure is a Kobold rune; Rising Echoes, the Crowded Crypt and Overflow are Undead runes; Dreamed Graves is a Spirit rune. Each is offered only when its tribe is in the run. The gate applies in every set, so Set 2 (no Undead) no longer offers Overflow or Rising Echoes.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)', quote: 'The 5 re-tags.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the rune defs: sets / tribes / cost / name / text)' },
    ],
    contentIds: ['rune_living_treasure', 'rune_rising_echoes', 'rune_crowded_crypt', 'rune_overflow', 'rune_dreamed_graves'],
    cardText: 'Overflow: **Overflow:** give your minions **+4/+4 permanently**.',
    currentBehaviour: 'Conforms (built with the tranche, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneDesignT0.test.ts', 'packages/sim/src/tribeGate.test.ts'],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-RUNE-OVERFLOW-SHOP-01',
    title: 'Rune of Overflow pays in the Shop phase too, and only to your board',
    statement:
      'Rune of Overflow gives your minions +4/+4 permanently for every Overflow, in the Shop phase, at End of Turn and in combat. Each copy held pays again. '
      + 'Rune of the Crowded Crypt held beside it keeps its own Shop amount, and neither one is counted twice. '
      + 'Both runes buff the minions on your board only, in every phase. Minions in your hand get nothing.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Discord screenshot, 2026-12-25 (player bug report, passed on by the owner)', quote: "No overflow proc'd during shop phase for when completing Gilded Chelsea with 1 shop spot open." },
      { kind: 'owner-chat', ref: 'Discord screenshot, 2026-12-25 (same player, passed on by the owner)', quote: "That rune is also proc'ing to hand. Not sure if intended" },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireSummonOverflow; packages/sim/src/reducer.ts (playerBoardBuffGain at settle)' },
    ],
    contentIds: ['rune_overflow', 's6_rune_overflow', 'rune_crowded_crypt'],
    currentBehaviour: 'Fixed 2026-12-25. The rune only had a combat half before, so an Overflow in the Shop gave nothing, and after a fight the bonus also went to the minions in hand.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/overflowSignal.test.ts', 'packages/sim/src/season1Undead.test.ts', 'packages/sim/src/runeFinalFour.test.ts'], lastVerifiedAt: '2026-12-25' },
  },
  {
    id: 'R-SET3RUNE-04',
    title: 'Set 3 rune design pass: seven reprices',
    statement:
      'Spearline costs 6 (was 7), Bartering 4 (was 6), the Spirit Crown 4 (was 6), Eventide 3 (was 4), the First Round 5 (was 4) and the Long Shift 3 (was 2). Body Counting pays every 6th friendly death (was every 8th); its badge counts x/6. Costs are global, so the Set 2 copies of Bartering, the First Round and the Long Shift change too.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)', quote: 'ALL the reprices in section 5 (Spearline 7->6, Bartering 6->4, Spirit Crown 6->4, Eventide 4->3, Body Counting 8 deaths->6, First Round 4->5, Long Shift 2->3).' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the rune defs: sets / tribes / cost / name / text)' },
    ],
    contentIds: ['rune_spearline', 'rune_bartering', 'rune_spirit_crown', 'rune_eventide', 'rune_body_counting', 'rune_first_round', 'rune_long_shift'],
    cardText: 'Body Counting: When **6** friendly minions die, get a random **Undead** minion.',
    currentBehaviour: 'Conforms (built with the tranche, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneDesignT0.test.ts', 'packages/sim/src/set3RunesBatch3.test.ts'],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-05',
    title: 'Second Showing (was the Grand Procession) and the War Drum wording',
    statement:
      'Grand Procession is renamed Second Showing, so it no longer shares a name with the T7 minion Grand Procession; its id and behaviour are unchanged. The War Drum reads "The first Shout you trigger each turn triggers an additional time." (one per-turn charge, the first Shout, Shop or combat; it was 2 more times until the planner balance of 2026-12-01).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)', quote: 'Tranche 0: hygiene, re-tags, cuts, restores, reprices, Grand Procession rename, War Drum wording.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (the rune defs: sets / tribes / cost / name / text)' },
    ],
    contentIds: ['rune_grand_procession', 'rune_war_drum'],
    cardText: 'The first **Shout** you trigger each turn triggers an additional time.',
    currentBehaviour: 'Conforms (built with the tranche, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3RuneDesignT0.test.ts'],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-RUNE-BASICDWARF-01',
    title: 'Basic Dwarves reads "Get a Dwarf" and is tagged Dwarf for the Runeforge board-fit',
    statement:
      'Basic Dwarves reads "Get a Dwarf. Repeat every Start of Turn." like the other Basic tribe runes, and its '
      + 'text carries the Dwarf word the board-fit matcher reads, so it counts as fitting a Dwarf board.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-27 (Set 3 rune audit follow-up)', quote: 'fix rune of basic dwarves text as well' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_basic_dwarf text; packages/content/src/runeSynergy.ts dwarf word' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-27: it read "Get a Dwarve", which also missed the dwarf board-fit word.',
    enforcement: { kind: 'scenario', refs: ['packages/content/src/basicDwarvesText.test.ts'], lastVerifiedAt: '2026-09-27' },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 1: Undead ──
  {
    id: 'R-SET3RUNE-06',
    title: "Lantern Keeper: a Lantern of Souls now, then every 2 turns",
    statement:
      "Taking the rune gets a Lantern of Souls at once, then another every 2 turn setups (the Rare Goods cadence). The badge counts the turns toward the next one.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/content/src/runes.ts rune_lantern_keeper (grant + recurringGrant everyTurns 2)" },
    ],
    contentIds: ["rune_lantern_keeper"],
    cardText: "Get a **Lantern of Souls**. Repeat every **2 turns**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-07',
    title: "Wake: every friendly Undead Echo trigger gives the Undead Aura +1 Attack",
    statement:
      "Every time a friendly Undead triggers its Echo, in the Shop, at End of Turn or in combat, the Undead Aura gains +1 Attack (per copy held). Each extra trigger (Sylus, a forced Echo, the Restless) counts on its own. In combat the living Undead feel it at once and the gain is permanent (R-AURA-02).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireRecruitDeathrattles (runeWakeShop); packages/core/src/combat/simulate.ts asEcho (raiseUndeadAura)" },
    ],
    contentIds: ["rune_wake"],
    cardText: "Whenever a friendly **Undead** triggers its **Echo**, give your **Undead Aura +1 Attack**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts", "packages/core/src/combat/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-08',
    title: "Second Wind: a risen minion gains +2/+2 permanently",
    statement:
      "After a friendly minion Rises (Shop or combat), it gains +2/+2. The gain is permanent: a Shop buff is, and a combat gain is carried back to its board card.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnRise (runeRiseRunesShop); packages/core/src/combat/simulate.ts runeRiseRunes (permaGain)" },
    ],
    contentIds: ["rune_second_wind"],
    cardText: "After a friendly minion **Rises**, give it **+2/+2** permanently.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts", "packages/core/src/combat/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-09',
    title: "Soul Toll: Avenge (4) gives the Undead Aura +1 Attack",
    statement:
      "Every 4th friendly death in a fight gives the Undead Aura +1 Attack: the living Undead feel it at once and the gain is permanent (R-AURA-02). It is an Avenge, so Fury doubles it. Built instead of the design doc's Unquiet.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Undead: do NOT build Rune of the Unquiet. Build Rune of the Soul Toll instead (B3: \"Avenge (4): give your Undead Aura +1 Attack.\"). Do not build Mortal Coil." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts runeAvenge(4, 'runeSoulToll')" },
    ],
    contentIds: ["rune_soul_toll"],
    cardText: "**Avenge (4):** give your **Undead Aura +1 Attack**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/core/src/combat/set3RuneDesignT1.test.ts", "packages/sim/src/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-10',
    title: "Gravedigger: a friendly Shop destroy gives your Undead +2/+2",
    statement:
      "After you destroy a friendly minion in the Shop (either destroy path, End of Turn included), every other Undead on your board gains +2/+2 (per copy held).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts afterShopDestroy (runeGravediggerShop)" },
    ],
    contentIds: ["rune_gravedigger"],
    cardText: "After you destroy a friendly minion in the **Shop**, give your **Undead +2/+2**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-11',
    title: "Soul Furnace: the Undead Aura also gives Health equal to half its Attack",
    statement:
      "The Undead Aura (the Lantern channel plus the buy channel) also gives every Undead Health equal to half its Attack, rounded up, per copy. The term lives in the run's Undead Aura Health, so it shows on the board, in hand, in the Shop and in combat, and it rises the moment the Aura's Attack rises, mid-fight included. The mid-fight rise is not carried back; the run re-derives it from the Aura's Attack.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts syncSoulFurnace (reducer action boundary); packages/core/src/combat/simulate.ts resyncSoulFurnace; packages/core/src/types.ts soulFurnaceHealth" },
    ],
    contentIds: ["rune_soul_furnace"],
    cardText: "Your **Undead Aura** also gives **Health** equal to **half** its **Attack**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts", "packages/core/src/combat/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-12',
    title: "Restless: a risen minion triggers its Echo",
    statement:
      "After a friendly minion Rises (Shop or combat), its Echo triggers once per copy held, through the shared Echo path: every Echo multiplier applies and every rune that hears an Echo (the Wake) counts it.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts runeRiseRunesShop (fireRecruitDeathrattles); packages/core/src/combat/simulate.ts runeRiseRunes (triggerEcho)" },
    ],
    contentIds: ["rune_restless"],
    cardText: "After a friendly minion **Rises**, trigger its **Echo**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts", "packages/core/src/combat/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-13',
    title: "Open Grave: the first friendly Shop destroy each turn gains Rise first",
    statement:
      "The first friendly minion you destroy in the Shop each turn gains Rise before it dies, so it Rises. A minion that already has Rise does not use up the turn's charge. The charge comes back at the start of each turn.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts armOpenGrave (destroyMinionInShop + settlePendingDeath); packages/sim/src/reducer.ts turn reset" },
    ],
    contentIds: ["rune_open_grave"],
    cardText: "The first friendly minion you destroy in the **Shop phase** each turn gains **Rise** before it dies.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT1.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  // ── Set 3 new-concept runes, Undead (owner review board 2026-11-23) ──
  {
    id: 'R-SET3-UNDEAD-1123-01',
    title: 'Shallow Graves: the first Undead you buy each turn gains Rise',
    statement:
      'The first Undead minion you buy each turn gains Rise. A bought card that already has Rise, or a non-Undead buy, does not use up the turn\'s charge. The charge comes back at the start of each turn. Buying is a Shop action, so the rune has no combat half.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (with a note)', quote: 'First undead per turn' },
      { kind: 'code', ref: 'packages/sim/src/set3UndeadRunes.ts shallowGravesOnBuy (applyOnBuy); resetSet3UndeadRunesTurn at turn setup' },
    ],
    contentIds: ['rune_shallow_graves'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Buy a Spear Warden, then a Footman Captain, in one turn: only the Spear Warden gains Rise.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-02',
    title: 'Grave Tithe: the 3rd friendly Rise of a combat banks 2 Gold for next turn, once per combat',
    statement:
      'Each combat counts your minions that Rise. When the third one Rises, you gain 2 Gold next turn, per copy held. It pays at most once per combat, however many more Rise. Only combat Rises count (the owner note reads "in a combat").',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (with a note)', quote: 'When 3 minions rise gain 2g next turn' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts the onRise listener under SET 3 UNDEAD RUNES (grantBonusGold)' },
    ],
    contentIds: ['rune_grave_tithe'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Five friendly minions Rise in one fight: you gain 2 Gold next turn, not 4.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-03',
    title: 'Dead Weight: every Overflow raises the Undead Aura +2 Attack, in every phase',
    statement:
      'Every time a friendly summon does not fit (an Overflow), your Undead Aura gains +2 Attack, per copy held. It works in the Shop and in combat. A combat gain is felt by your living Undead at once and is kept after the fight.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/sim/src/set3UndeadRunes.ts deadWeightOnOverflow (fireSummonOverflow); simulate.ts the summonOverflow listener (raiseUndeadAura)' },
    ],
    contentIds: ['rune_dead_weight'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'A Footman Captain dies on a full board and its Footman does not fit: your Undead Aura gains +2 Attack.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-04',
    title: 'Rank and File: friendly Footmen and Spear Wardens have Taunt',
    statement:
      'Every friendly Footman and Spear Warden has Taunt: on the board, in hand (the ones held when the rune is taken too), every later arrival, every combat summon, and a Rise or Rebirth return (a return is a summon). Other minions are unaffected.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: 'this should work from hand too, like playing one from hand' },
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/sim/src/set3UndeadRunes.ts rankAndFileGraft (applyRuneGrafts); simulate.ts rankAndFileTaunt (summonMinion + returnSummonGrants)' },
    ],
    contentIds: ['rune_rank_and_file'],
    currentBehaviour: 'Conforms since 2026-12-21. Before, the ones already in hand or on the board when the rune was taken never got Taunt.',
    example: 'A Footman Captain dies in combat: its Footman lands with Taunt, and when the Footman Rises it still has Taunt.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-05',
    title: 'Bone Pile: Start of Combat, a Skeleton for every 2 Undead you control',
    statement:
      'At Start of Combat, count your living Undead once, then summon one Skeleton for every 2 of them (rounded down), per copy held. A full board overflows the extra Skeletons. It is a Start of Combat rune, so Rune of Twilight repeats it, and the Shop\'s Start of Combat replays (Combat Prowess) summon real Skeletons.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat (BONE PILE); packages/sim/src/set3UndeadRunes.ts set3UndeadSocReplays' },
    ],
    contentIds: ['rune_bone_pile'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Five Undead at Start of Combat: two Skeletons.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-06',
    title: 'Second Burial: a friendly minion that already Rose dies, a Skeleton with its Attack',
    statement:
      'When a friendly minion that has already Risen dies, summon a Skeleton beside it whose Attack is raised to that minion\'s Attack, per copy held. The first death (the one it Rose from) does not count. In combat "already Rose" means it Rose this fight; in the Shop it means the body came back by a Shop Rise.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts the avenge listener under SET 3 UNDEAD RUNES (attackFloor); packages/sim/src/set3UndeadRunes.ts secondBurialNoteRise / secondBurialOnShopDeath' },
    ],
    contentIds: ['rune_second_burial'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'A 2/2 with Rise dies, Rises, grows to 6 Attack and dies again: a Skeleton with 6 Attack.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-07',
    title: 'Night Watch: Start of Combat, a Spear Warden with double its bonus',
    statement:
      'At Start of Combat, summon a Spear Warden per copy held. Its Spear Warden bonus (the +4/+2 for every Spear Warden that died this game) counts twice: once from its summon and once more from the rune, and every Spear Warden death in that fight pays it twice. Rune of Twilight repeats it; the Shop\'s Start of Combat replays summon a real Warden with the doubled bonus.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat (NIGHT WATCH) + noteCardDeath (nightWatchUids)' },
    ],
    contentIds: ['rune_night_watch'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Two Spear Wardens died this game (+8/+4): the Night Watch Warden lands as a 4/2 with +16/+8.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-08',
    title: 'Requiem: every Undead Aura rise gives your Undead +1/+1 permanently, 5 times per turn',
    statement:
      'Every time your Undead Aura improves (any source, Attack or Health, in the Shop or in combat), your Undead on the board gain +1/+1 permanently, per copy held. It pays at most 5 times per turn, the Shop and that turn\'s combat together; the budget comes back at the start of each turn. Its own grant is a plain buff and never raises the Aura, so it cannot loop.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: 'packages/sim/src/set3UndeadRunes.ts requiemOnAuraRise (every Shop Aura writer); simulate.ts requiemCombat (grantUndeadAura / grantUndeadBuyAtk); reducer questCombatMods requiemLeft' },
    ],
    contentIds: ['rune_requiem'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Two Lanterns of Souls in the Shop, then four Aura rises in combat: 2 in the Shop and 3 in combat pay, the fourth combat one does not.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-UNDEAD-1123-09',
    title: 'Undying Legion: Avenge (5), get a random Undead and summon it from hand',
    statement:
      'Every 5th friendly death in combat, get a random Undead minion (from your pool, at or below your tier), then summon a copy of it from your hand the way Spirits do: the card stays in your hand. With a full hand or a full board you still get the card, but nothing is summoned. It is an Avenge rune, so Rune of Fury repeats it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (with a note)', quote: 'Avenge (5): get a random undead minion and summon it from hand.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runeAvenge(undyingLegionAvenge) (grantRandomMinion + summonCopyFromHand)' },
    ],
    contentIds: ['rune_undying_legion'],
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    example: 'Five of your minions die in a fight: a random Undead reaches your hand and a copy of it joins the fight.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3UndeadRunes.test.ts', 'packages/sim/src/set3UndeadRunes.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 2: Celestial (the Event Horizon slot is left empty) ──
  {
    id: 'R-SET3RUNE-14',
    title: "Heralding Star: a friendly Celestial Shout gives your Starform +3/+3",
    statement:
      "Every time a friendly Celestial triggers its Shout (a play, a re-fire, each extra fire), your Starform gains +3/+3 per copy. With no Starform nothing happens. In combat the gain is banked and lands on the Starform when the Shop opens (the Starform is a Shop token), after any Shop-only Shout that creates one.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireBattlecryTriggered (runeCelestialShoutShop); packages/core/src/combat/simulate.ts battlecryTriggered listener + gainStarform; packages/sim/src/reducer.ts settle (playerStarformGain)" },
    ],
    contentIds: ["rune_heralding_star"],
    cardText: "After a friendly **Celestial** triggers its **Shout**, give your **Starform +3/+3**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts", "packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-15',
    title: "Stellar Echoes: your Celestials have \"Echo: give your Starform +2/+2\"",
    statement:
      "Every friendly Celestial (board, hand, later arrivals, combat summons) carries \"Echo: give your Starform +2/+2\" (per copy). A Gilded Celestial pays the same. In the Shop the Starform grows at once; in combat the gain is banked and lands when the Shop opens.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts applyRuneGrafts + RECRUIT_FACTORIES.deathrattleBuffStarform; packages/core/src/combat/simulate.ts graftBatch3Runes; packages/core/src/effects/factories.ts deathrattleBuffStarform" },
    ],
    contentIds: ["rune_stellar_echoes"],
    cardText: "Give your **Celestials** \"**Echo:** give your **Starform +2/+2**.\"",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts", "packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-16',
    title: "Scattered Light: buying your Starform Collapses it instead",
    statement:
      "When you buy your Starform, it Collapses instead of being consumed by your left-most Celestial: half its stats, rounded up, to 3 unique random Celestials plus any extra Collapse hits. The price is still paid and it still counts as a buy; the Collapse listeners (Zenith, Eventide) hear a Collapse.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/starform.ts buyStarform" },
    ],
    contentIds: ["rune_scattered_light"],
    cardText: "When you buy your **Starform**, it **Collapses** instead.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-17',
    title: "Gravity: each minion your Starform consumes gives your Celestials +2/+2",
    statement:
      "Every Shop minion your Starform consumes (a full-row creation, Accretion, extra bites) gives the Celestials on your board +2/+2 per copy. Only the Starform's own consumes count (a Demon's does not).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts consumeShopOffer (runeGravityShop, the Starform as eater)" },
    ],
    contentIds: ["rune_gravity"],
    cardText: "When your **Starform** Consumes a minion, give your **Celestials +2/+2**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-18',
    title: "Afterglow: your Starform leaving the Shop gets a Star Crash",
    statement:
      "When your Starform leaves the Shop by a buy, a Collapse or a consume, you get a Star Crash (per copy). The Star Destroyer's silent exit does not count.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireStarformRemoved" },
    ],
    contentIds: ["rune_afterglow"],
    cardText: "When your **Starform** leaves the **Shop**, get a **Star Crash**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-19',
    title: "Starsong: a friendly Celestial Shout gives your Celestials +2/+2",
    statement:
      "Every time a friendly Celestial triggers its Shout, your Celestials gain +2/+2 (per copy): the board in the Shop (permanent), the living Celestials in combat (for that fight).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts runeCelestialShoutShop; packages/core/src/combat/simulate.ts battlecryTriggered listener" },
    ],
    contentIds: ["rune_starsong"],
    cardText: "After a friendly **Celestial** triggers its **Shout**, give your **Celestials +2/+2**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts", "packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-20',
    title: "Guiding Star: a friendly Celestial Echo casts a Star Crash on a random friendly Celestial",
    statement:
      "Every time a friendly Celestial triggers its Echo (Shop, End of Turn or combat, each extra trigger included), the rune casts a Star Crash (per copy) on a random other friendly Celestial. It is a real cast: spell counters and cast watchers hear it. A Gilded Echo body does not double it. No other Celestial: no cast.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireRecruitDeathrattles (runeGuidingStarShop); packages/core/src/combat/simulate.ts asEcho (runeCastStarCrash)" },
    ],
    contentIds: ["rune_guiding_star"],
    cardText: "Whenever a friendly **Celestial** triggers its **Echo**, cast a **Star Crash** on a random friendly **Celestial**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts", "packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-21',
    title: "Star Crash resolves in combat",
    statement:
      "A Star Crash cast in combat (the Guiding Star, or any combat re-cast) gives the aimed Celestial +5/+7 plus spell power, then the same on a random living friendly minion (the target may be picked again), with Falling Embers' bonus folded into both, exactly as in the Shop. It used to fizzle in combat.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Rune of the Guiding Star: Whenever a friendly Celestial triggers its Echo, cast a Star Crash on a random friendly Celestial. (approved as written)" },
      { kind: 'code', ref: "packages/core/src/effects/factories.ts resolveCombatSpellCastInner (spellBuffTargetAndRandomFriendly); packages/sim/src/reducer.ts questCombatMods starCrashBonus" },
    ],
    contentIds: ["starcrash", "rune_guiding_star", "rune_falling_embers"],
    cardText: "Give a **Celestial +5/+7**. It also casts on a random friendly minion.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-22',
    title: "Meteor Storm: every Star Crash you cast is cast again on a different friendly Celestial",
    statement:
      "Whenever you cast a Star Crash (Shop, End of Turn or combat, any caster, a cast on the Starform included), it is cast again (per copy) on a different random friendly Celestial. The extra cast is a real cast but never repeats itself (no loop). With no other friendly Celestial nothing happens. It fills the Celestial Epic slot the Event Horizon left; it is named the Meteor Storm because the owner's name, Meteor Shower, is already the Set 3 Celestial Epic rune_meteor_shower.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "meteor shower is fine" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts castSpell (runeMeteorStormShop, METEOR_ECHOING latch); packages/core/src/combat/simulate.ts runeMeteorStorm via ctx.onStarCrashCast; packages/core/src/effects/factories.ts the Star Crash combat case" },
    ],
    contentIds: ["rune_meteor_storm"],
    cardText: "Whenever you cast a **Star Crash**, cast it again on a different friendly **Celestial**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT2.test.ts", "packages/core/src/combat/set3RuneDesignT2.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 3: Spirit + Dwarf ──
  {
    id: 'R-SET3RUNE-23',
    title: "Call and Answer: a friendly Spirit Shout or Rally gives the left-most minion in your hand +2/+2",
    statement:
      "Every time a friendly Spirit triggers a Shout or a Rally (Shop, End of Turn or combat, each extra fire included), the left-most minion in your hand (spells skipped) gains +2/+2 per copy. A hand buff is permanent (R-HAND-02); in combat it lands live on the hand card. An empty hand: nothing.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireBattlecryTriggered + fireShopRally (runeCallAndAnswerShop); packages/core/src/combat/simulate.ts battlecryTriggered listener + bumpRally (callAndAnswer, buffHand)" },
    ],
    contentIds: ["rune_call_and_answer"],
    cardText: "After a friendly **Spirit** triggers a **Shout** or **Rally**, give the left-most minion in your hand **+2/+2**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts", "packages/core/src/combat/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-24',
    title: "Encore: the first Reveler you sell each turn also pays the left-most minion in your hand",
    statement:
      "The first Reveler you sell each turn also gives the bonus it just paid your board (the Traveling Festival's extra included) to the left-most minion in your hand, per copy. Only a real sale counts; a Reveler re-fire (Shared Revelry) does not. The charge returns each turn.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts revelerSell (lastRevelerPay) + fireOnMinionSold (runeEncoreShop); packages/sim/src/reducer.ts turn reset" },
    ],
    contentIds: ["rune_encore"],
    cardText: "The first **Reveler** you sell each turn also gives its bonus to the left-most minion in your hand.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  // ── Set 3 new-concept runes, Spirits (owner review board 2026-11-23) ──
  {
    id: 'R-SET3-NEW-SPIRIT-01',
    title: 'Last Dance: every Reveler you sell gives your left-most Spirit +3/+3 permanently',
    statement: 'Last Dance (Basic Spirit, 2, Set 3). Every Reveler you sell gives the left-most Spirit on your board +3/+3 per copy, permanently (a Shop buff). It is heard after the Reveler has left the board, so the Reveler never pays itself. One payout per sale: a Reveler re-fire (Shared Revelry) is not a second sale. No Spirit on the board: nothing.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 3 Runes review board artifact, 2026-11-23: the owner voted Yes on this rune (no note). The vote approves the board card; the details in the statement that the card does not print are build calls.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireOnMinionSold (runeLastDanceShop)' },
    ],
    contentIds: ['rune_last_dance'],
    cardText: 'After you **Sell** a **Reveler**, give your left-most Spirit **+3/+3** permanently.',
    currentBehaviour: 'Conforms as of 2026-11-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3NewRunesSpirits.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-NEW-SPIRIT-02',
    title: 'Welcome Party: the first Spirit you buy each turn costs 1 less',
    statement: 'Welcome Party (Basic Spirit, 2, Set 3). The first Spirit you buy from the Shop each turn costs 1 Gold less per copy, floored at 0, stacking with every other discount (the cost coin shows it: one price source, offerBuyPrice). A buy that is free anyway (Festival Wages, the Freedom rift) does not spend it; the next Spirit takes it. The charge returns each turn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 3 Runes review board artifact, 2026-11-23: the owner voted Yes on this rune (no note). The vote approves the board card; the details in the statement that the card does not print are build calls.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts offerBuyPrice (welcomeOff) + buy + turn reset' },
    ],
    contentIds: ['rune_welcome_party'],
    cardText: 'Your first Spirit each turn costs **1** less.',
    currentBehaviour: 'Conforms as of 2026-11-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3NewRunesSpirits.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-NEW-SPIRIT-03',
    title: 'Bonfire: Reveler payouts also land on the minions in your hand',
    statement: 'Bonfire (Epic Spirit, 4, Set 3). Every Reveler payout (a sale, or a re-fire such as Shared Revelry) also goes to the minions in your hand with the same audience rule as the board: Flame and Tide Revelers pay the Spirits in hand, a Grove Reveler pays every minion in hand. Spells in hand are never paid. A hand buff is permanent (R-HAND-02). A second copy adds nothing (the sweetener family).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 3 Runes review board artifact, 2026-11-23: the owner voted Yes on this rune (no note). The vote approves the board card; the details in the statement that the card does not print are build calls.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts revelerSell' },
    ],
    contentIds: ['rune_bonfire'],
    cardText: 'Your **Reveler** bonuses also apply to the minions in your hand.',
    currentBehaviour: 'Conforms as of 2026-11-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3NewRunesSpirits.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-NEW-SPIRIT-04',
    title: 'Kindred Rally: a minion summoned from your hand in combat fires your left-most Rally',
    statement: "Kindred Rally (Epic Spirit, 4, Set 3). In combat, every minion that lands from your hand (a Spirit hand-summon, Rope Wrangler's Echo, the Waking Reserve's copy) fires the left-most living Rally on its side once per copy: a free Rally with every Rally multiplier folded, the Rally watchers and the tallies. The arrival itself answers when it is the left-most Rally body. Combat only, as printed. No Rally body, or no room for the summon: nothing. Bounded: each hand card summons once per combat, and it counts as summoned before its landing sets anything off, so a Rally that summons from the hand (Seedling Spirit) cannot pick the same card again. The Waking Reserve copy leaves its card unmarked, as before.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 3 Runes review board artifact, 2026-11-23: the owner voted Yes on this rune (no note). The vote approves the board card; the details in the statement that the card does not print are build calls.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts placeSummon (fromHand), fireFreeRally' },
    ],
    contentIds: ['rune_kindred_rally'],
    cardText: 'When you summon a minion from your hand in combat, trigger your left-most **Rally**.',
    currentBehaviour: 'Conforms as of 2026-11-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/set3NewRunesSpirits.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-NEW-SPIRIT-05',
    title: 'Deep Slumber: minions in your hand gain double stats from every source, bounded',
    statement: "Deep Slumber (Epic Spirit, 4, Set 3). Every stat gain on a minion in your hand is paid once more per copy held (x2 with one copy, x3 with two), exactly once, at the moment it lands. Outside combat that is `addBuff`, the one chokepoint run-side gains cross: Shop actions, End of Turn (so the fight that follows already reads the doubled hand), Start of Turn, a run-wide gain reaching held cards at settle, a mirrored gain. In combat it is `buffHand`; the carry-back records the doubled amount and settle does not double it again. Not a gain: a card's starting stats as it enters the hand, a Gild's doubled base, a spell that sets stats, a loss, the display-only Undead Aura, and anything on a spell or a Ruby. A temporary Whisper comes off whole. Bounded: the doubling fires no trigger of its own, and Handy Flame still reacts once per action. A run-wide gain made DURING a fight reaches the hand at settle, as it did before, so it is doubled there and a hand-summon in that same fight does not carry it.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 3 Runes review board artifact, 2026-11-23: the owner voted Yes on this rune (no note). The vote approves the board card; the details in the statement that the card does not print are build calls.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts addBuff (deepSlumberExtra, withoutDeepSlumber); packages/sim/src/reducer.ts settleCombat; packages/core/src/combat/simulate.ts ctx.buffHand' },
    ],
    contentIds: ['rune_deep_slumber'],
    cardText: 'Minions in your hand gain **double** stats from every source.',
    currentBehaviour: 'Conforms as of 2026-11-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/deepSlumber.test.ts', 'packages/core/src/combat/set3NewRunesSpirits.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3RUNE-25',
    title: "Overture: a Crescendo now, then every 2 turns",
    statement:
      "Taking the rune gets a Crescendo at once, then another every 2 turn setups. The badge counts the turns toward the next one.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/content/src/runes.ts rune_overture (grant + recurringGrant everyTurns 2)" },
    ],
    contentIds: ["rune_overture"],
    cardText: "Get a **Crescendo**. Repeat every **2 turns**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-26',
    title: "Kindred Hand: a Spirit played gives the left-most minion in your hand +1/+1 per Spirit you control",
    statement:
      "After you play a Spirit, the left-most minion in your hand (spells skipped) gains +1/+1 for each Spirit on your board, the played one included (per copy). The badge prints what the next Spirit you play will pay. Replaces the Beckoning in the Spirit Basic slot.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "kindred hand is fine" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts runeDesignPlayRunes + kindredHandValue; packages/ui/src/runeTally.ts" },
    ],
    contentIds: ["rune_kindred_hand"],
    cardText: "After you play a **Spirit**, give the left-most minion in your hand **+1/+1** for each **Spirit** you control.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-27',
    title: "Whetstone: a Dwarf played gives your other Dwarves +1 Attack",
    statement:
      "Whenever you play a Dwarf, your other Dwarves on the board gain +1 Attack (per copy). Each is a \"gains Attack\" event for Kneel, Tankerchief and the Anvil.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts runeDesignPlayRunes (playCard's chokepoint)" },
    ],
    contentIds: ["rune_whetstone"],
    cardText: "Whenever you play a **Dwarf**, give your other **Dwarves +1 Attack**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-28',
    title: "Anvil: a friendly Dwarf's Attack gain also gives that much Health",
    statement:
      "Whenever a friendly Dwarf on the board gains Attack (Shop, End of Turn or combat, per gain), it also gains that much Health (per copy). A Health gain never re-fires it, so it cannot loop with Kneel or Tankerchief.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnGainAttack (gained); packages/core/src/combat/simulate.ts ctx.buff" },
    ],
    contentIds: ["rune_anvil"],
    cardText: "Whenever a friendly **Dwarf** gains **Attack**, it also gains that much **Health**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts", "packages/core/src/combat/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-29',
    title: "Satchel: a card added to your hand gives your Dwarves +1/+1",
    statement:
      "Whenever a card is added to your hand, from any source, your Dwarves gain +1/+1 (per copy): the board in the Shop (permanent), the living Dwarves in combat (for that fight). A card that reaches the hand in combat arrives in the run at settle, and that arrival pays the board too, exactly as the other \"card added to hand\" reactors (Gangplank) do.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Approved as written: Every Undead, Celestial, Spirit and Dwarf rune in section 4, EXCEPT the four noted below." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnGainCard (runeSatchelShop); packages/core/src/combat/simulate.ts emitGainCard" },
    ],
    contentIds: ["rune_satchel"],
    cardText: "Whenever a card is added to your hand, give your **Dwarves +1/+1**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT3.test.ts", "packages/core/src/combat/set3RuneDesignT3.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 4: hybrids ──
  {
    id: 'R-SET3RUNE-30',
    title: "Minted Gems: every 8 Gold you spend gets a random Ruby",
    statement:
      "The Gold-spent meter (every spend, any phase that spends Gold) trips every 8 Gold; each trip gets one random Ruby, drawn from all six Ruby types on the run cursor, into your hand (hand cap respected, like every meter grant). The badge prints the meter (x/8).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "When you spend 8 Gold, get a random Ruby." },
      { kind: 'code', ref: "packages/content/src/runes.ts rune_minted_gems (runeThreshold gold per 8, grantRandomRuby); packages/sim/src/recruit.ts payRuneThresholdInner (mintRandomRubies)" },
    ],
    contentIds: ["rune_minted_gems"],
    cardText: "Every **8 Gold** spent, get a random **Ruby**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-31',
    title: "Gem Crypt: a friendly minion that Rises keeps its Rubies",
    statement:
      "When a friendly minion Rises (Shop or combat), the returned printed body also gets back the Ruby stats it carried when it died: its Shop Ruby ledger, plus in combat the Ruby stats it gained that fight. A body with no Rubies returns as printed (R-RISE-01).",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Not built: Event Horizon, Beckoning, Tavern Tab." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts riseReturn; packages/core/src/combat/simulate.ts the Rise body (gemCryptRuby)" },
    ],
    contentIds: ["rune_gem_crypt"],
    cardText: "Friendly minions that **Rise** keep their **Rubies**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-32',
    title: "Pallbearer: a friendly Undead death gives the left-most minion in your hand +2/+2",
    statement:
      "Every friendly Undead death (a Shop destroy or a combat death, never a sale) gives the left-most minion in your hand (spells and Rubies skipped) +2/+2 per copy. A hand buff is permanent (R-HAND-02); in combat it lands live on the hand card. An empty hand: nothing.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Not built: Event Horizon, Beckoning, Tavern Tab." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnFriendDeath (runePallbearerShop); packages/core/src/combat/simulate.ts avenge bus listener (buffHand)" },
    ],
    contentIds: ["rune_pallbearer"],
    cardText: "When a friendly **Undead** dies, give the left-most minion in your hand **+2/+2**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-33',
    title: "Star Tap: a Dwarven Ale cast gives your Starform +3/+3",
    statement:
      "Every Dwarven Ale cast (Shop, End of Turn or combat) gives your Starform +3/+3 per copy. A combat gain is banked and lands when the Shop exists again (the Starform deferral). No Starform: nothing.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Not built: Event Horizon, Beckoning, Tavern Tab." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts castSpell (runeStarTapShop); packages/core/src/combat/simulate.ts spellResolved (gainStarform)" },
    ],
    contentIds: ["rune_star_tap"],
    cardText: "When you cast a **Dwarven Ale**, give your **Starform +3/+3**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-34',
    title: "Closing Time (the owner's Last Call): selling a Reveler gets a Dwarven Ale",
    statement:
      "Every Reveler you sell gets a random Dwarven Ale per copy (hand cap overflow-safe, like every earned grant). Shipped as \"Closing Time\" because the Set 2 Dwarf rune rune_last_call already owns the name \"Last Call\".",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "last call is good" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnMinionSold (REVELER_IDS branch)" },
    ],
    contentIds: ["rune_closing_time"],
    cardText: "When you sell a **Reveler**, get a **Dwarven Ale**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-35',
    title: "Grim Toast: your Dwarves also get your Undead Aura (the whole live Aura)",
    statement:
      "A non-Undead Dwarf gets the full live Undead Aura: its Attack (the Lantern channel and the buy channel) and its Health (the Soul Furnace term included), through the same Aura fold the Undead use: board, hand, Shop offers, combat seeding, and every live mid-fight Aura rise. An Undead Dwarf already has the Aura and is never paid twice. It is the Aura itself, not a mirror of Attack gains.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "should just inherit the undead aura stat not just attack" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts foldedAuraOf + grimToastFold; packages/core/src/combat/simulate.ts applyAuras + grimToastLive; packages/ui/src/Recruit.tsx + instView.ts" },
    ],
    contentIds: ["rune_grim_toast"],
    cardText: "Your **Dwarves** also get your **Undead Aura**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts", "packages/ui/src/set3RuneT4Tally.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-36',
    title: "Gem Star: the first 4 Rubies you cast each turn also give your Starform their stats",
    statement:
      "The first 4 Rubies cast each turn (Shop, End of Turn, then that turn's combat, one shared count reset at turn setup) also give your Starform the stats that Ruby gave, per copy. A bounce or relay is not a cast and does not count. In the Shop it needs a Starform; a combat gain is banked. The badge prints this turn's count out of 4.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Not built: Event Horizon, Beckoning, Tavern Tab." },
      { kind: 'code', ref: "packages/sim/src/recruit.ts runeRubyCastShop (gemStarThisTurn); packages/sim/src/reducer.ts questCombatMods (gemStarLeft); packages/core/src/effects/factories.ts playRubyOn (onRubyCast)" },
    ],
    contentIds: ["rune_gem_star"],
    cardText: "The first **4 Rubies** you cast each turn also give your **Starform** their stats.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts", "packages/ui/src/set3RuneT4Tally.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-37',
    title: "Keepsake Gem: every Ruby also casts on the left-most minion in your hand",
    statement:
      "Every Ruby cast on a minion (Shop, End of Turn or combat, every Ruby, not only the first each turn) also gives its stats (and in the Shop its Ruby rider) to the left-most minion in your hand, per copy. The relay is a plain stat grant, never a Ruby cast, so no Ruby-cast trigger hears it and it cannot loop. An empty hand: nothing.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "do keepsake gem made stronger" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireOnRubyPlayed (runeRubyCastShop); packages/core/src/effects/factories.ts playRubyOn (onRubyCast) + simulate.ts runeRubyCastCombat" },
    ],
    contentIds: ["rune_keepsake_gem"],
    cardText: "Your **Rubies** also cast on the left-most minion in your hand.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT4.test.ts", "packages/core/src/combat/set3RuneDesignT4.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  // ── Set 3 new hybrid runes (owner review board 2026-11-23) ──
  {
    id: 'R-SET3HYBRID-01',
    title: "Gem Whispers: a Whisper you cast on a minion also casts a Ruby on it",
    statement:
      "Every Whisper cast that lands on a friendly minion (any Whisper, any target minion, any caster, both phases: a cast from hand, a Yazzus repeat, Whisp's echo, Twin Tongues' copy, Whaloo in combat) also casts one plain Ruby on that minion per copy held, through the one Ruby chokepoint of each phase (Shop `playRubiesOn`, combat `playRubyOn`), so the live Ruby strength and every Ruby watcher apply. The Ruby is permanent in the Shop and combat-only in combat (R-BUFF-PERM). A Ruby is not a Whisper, so it can never re-trigger the rune.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: "packages/sim/src/recruit.ts castSpell -> gemWhispersShop; packages/core/src/combat/simulate.ts onWhisperCast -> gemWhispersCombat" },
    ],
    contentIds: ["rune_gem_whispers"],
    cardText: "**Whispers** you cast on a minion also cast a **Ruby** on it.",
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3HybridRunes1123.test.ts", "packages/core/src/combat/set3HybridRunes1123.test.ts"],
      lastVerifiedAt: '2026-11-23',
    },
  },
  {
    id: 'R-SET3HYBRID-02',
    title: "Brewed Whispers: every Dwarven Ale you cast gets a random Whisper",
    statement:
      "Every Dwarven Ale cast (Shop, End of Turn and combat; any caster; each cast of a multicast is its own) gets one random Whisper per copy held, from the tier-gated Whisper pool (R-WHISPER-TIER-01: your tier and below, owners in the run's set). A combat grant reaches the hand like every combat hand grant.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: "packages/sim/src/recruit.ts castSpell -> brewedWhispersShop (mintRandomWhispers); packages/core/src/combat/simulate.ts spellResolved -> brewedWhispersCombat (grantRandomWhispers)" },
    ],
    contentIds: ["rune_brewed_whispers"],
    cardText: "After you cast a **Dwarven Ale**, get a random **Whisper**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3HybridRunes1123.test.ts", "packages/core/src/combat/set3HybridRunes1123.test.ts"],
      lastVerifiedAt: '2026-11-23',
    },
  },
  {
    id: 'R-SET3HYBRID-03',
    title: "Haunted Hand: a hand minion gaining stats gives your Undead Aura +1 Attack, 5 times per turn",
    statement:
      "Each minion in your hand that gains stats (Shop and End of Turn: the reducer's per-action hand stat diff, the Dream Mirror boundary, one count per gainer per action; combat: every `buffHand` on a hand minion) raises the Undead Aura +1 Attack per copy held, through the Lantern channel (permanent, R-AURA-02; live mid-fight). Only the first 5 gains each turn pay; the cap is shared by the Shop and that turn's combat (combat reads what the Shop left through `hauntedHandLeft`) and re-arms at the next turn. Spells in hand never count. The printed cap counts down once a use is spent.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner vote 2026-11-23 (voted Yes on the printed text, no note)' },
      { kind: 'code', ref: "packages/sim/src/recruit.ts fireStatGainReactors -> hauntedHandShop; packages/core/src/combat/simulate.ts buffHand -> hauntedHandCombat; packages/ui/src/runeText.ts rune_haunted_hand" },
    ],
    contentIds: ["rune_haunted_hand"],
    cardText: "When a minion in your hand gains stats, give your **Undead Aura +1 Attack**. **(5 times per turn)**",
    currentBehaviour: 'Conforms (built with the rune, 2026-11-23).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3HybridRunes1123.test.ts", "packages/core/src/combat/set3HybridRunes1123.test.ts"],
      lastVerifiedAt: '2026-11-23',
    },
  },
  // ── Set 3 rune design pass (owner 2026-09-27), tranche 5: Menagerie + neutral ──
  {
    id: 'R-SET3RUNE-38',
    title: "Menagerie (Set 3): get a random Kobold, Dwarf, Undead, Spirit and Celestial",
    statement:
      "Taking the rune gets one random minion of each Set 3 tribe at or below your tier (the set-1 and set-2 Menageries' shape, this set's tribes). A second copy re-grants.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Build tranche 5: Menagerie (Set 3), Unity (build last, behind a prototype and tests), and Heavy Hand." },
      { kind: 'code', ref: "packages/content/src/runes.ts rune_menagerie_set3 (multi grant randomTribe)" },
    ],
    contentIds: ["rune_menagerie_set3"],
    cardText: "Get a random **Kobold, Dwarf, Undead, Spirit, and Celestial**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT5.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-39',
    title: "Unity: while you control all 5 minion types, your minions count as every type",
    statement:
      "While your board NATURALLY controls every active minion type (printed tribes and All-types cards; Unity's own grant never counts, so it cannot hold itself up), every board minion counts as every type: in the Shop through isTribe (re-read at every action boundary and at a play, a sale, a Shop death and End of Turn), in combat through universalTribe on the living minions, re-read after every death and summon. When the full house breaks, the grant is withdrawn at once. Hand cards are not \"your minions\". A Unity body counts as Undead and so takes the whole Undead Aura (Lantern and buy Attack, Health) as a fold, never baked; in combat once, and not taken back mid-fight.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Unity (build last, behind a prototype and tests; E6: \"While you control all 5 minion types, your minions count as every type\")" },
      { kind: 'code', ref: "packages/sim/src/recruit.ts isTribe / isTribeNatural / syncUnity / unityAuraFold; packages/sim/src/reducer.ts action boundary; packages/core/src/combat/simulate.ts syncUnityCombat (seeding, noteCardDeath, summonEntryEffects)" },
    ],
    contentIds: ["rune_unity"],
    cardText: "While you control all **5** minion types, your minions count as **every type**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT5.test.ts", "packages/core/src/combat/set3RuneDesignT5.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-SET3RUNE-40',
    title: "Heavy Hand: damage your minions deal counts double toward Pummel",
    statement:
      "Every landed hit a friendly minion deals advances its Pummel meter by double the damage (one extra share per copy). The tally carries over as every Pummel tally does; the per-combat payout cap still binds. Damage is dealt only in combat, so the rune acts only there.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Owner rulings 2026-09-27 on the Set 3 rune design pass (set3-rune-design.md)", quote: "Build tranche 5: Menagerie (Set 3), Unity (build last, behind a prototype and tests), and Heavy Hand." },
      { kind: 'code', ref: "packages/core/src/combat/simulate.ts noteDamageDealt" },
    ],
    contentIds: ["rune_heavy_hand"],
    cardText: "Damage your minions deal counts **double** toward **Pummel**.",
    currentBehaviour: 'Conforms (built with the rune, 2026-09-27).',
    enforcement: {
      kind: 'scenario',
      refs: ["packages/sim/src/set3RuneDesignT5.test.ts", "packages/core/src/combat/set3RuneDesignT5.test.ts"],
      lastVerifiedAt: '2026-09-27',
    },
  },
  {
    id: 'R-RUNE-34',
    title: 'The player cannot skip the Runeforge',
    statement:
      'Once a Runeforge opens, the player must buy a rune before the turn goes on. There is no skip or leave '
      + 'control for the player (the free once-per-game Re-roll is still allowed). The engine\'s skip action exists '
      + 'only for bots, fixtures and replays.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Rules-wiki review, 2026-09-29 (asked whether the forge should have a Skip button)', quote: 'no skipping allowed now' },
      { kind: 'code', ref: 'packages/ui (no dispatch of skipRuneforge); packages/sim/src/reducer.ts skipRuneforge kept for bots/pilots' },
    ],
    currentBehaviour:
      'Conforms: no UI control dispatches skipRuneforge. The forge opens on turn 6 (8 Gold) and turn 9 (10 Gold) and '
      + 'runes cost 3 to 6, so a player is not expected to be priced out; an effect that drains Gold before the '
      + 'forge could still leave a player unable to buy, which is not separately guarded.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeforgeNoSkip.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-RUNE-35',
    title: 'Drakko: get a Drakko, and every Drakko is a Dragon AND a Spirit for the rest of the game',
    statement:
      "Drakko (Epic, 4 Gold, Set 2 and Set 3) grants a regular Drakko and makes EVERY Drakko of the run a "
      + "Dragon and a Spirit, on top of its own type: Shop offers, hand, board, Gilded copies, Discover options and "
      + "combat bodies, including Drakkos already held and ones gained later. It is the same card, so it triples with "
      + "regular Drakkos and the Gilded copy keeps the types. It counts for every tribe check, tally, aura and synergy "
      + "in every phase, and recorded boards keep it. A second copy changes no types. The forge offers it when EITHER "
      + "Dragon or Spirit is one of the run's tribes, and it is categorised under both tribes.",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner rune ask 2026-10-03', quote: 'add this rune to set 2 and 3: All Drakko - 4 cost: Get a Drakko with Dragon/Spirit type.' },
      { kind: 'owner-chat', ref: 'Owner follow-up 2026-10-03 (gate)', quote: 'if either tribe is in a set it should be offered. categorize it as a dragon and/or spirit rune' },
      { kind: 'owner-chat', ref: 'Owner follow-up 2026-10-03 (pool, name)', quote: 'Epic. Rune of Drakko' },
      { kind: 'owner-chat', ref: 'Owner rework 2026-10-03', quote: "for drakko - it SHOULD triple with regular drakkos. sorry, reword the rune a bit. It should be Get a Drakko. Drakko is a Dragon/Spirit this game. this makes all drakkos in shop and everywhere a dragon/spirit. it isnt a new minion, it's just a drakko that has new types." },
      { kind: 'code', ref: 'packages/sim/src/state.ts RunState.cardTribes; packages/sim/src/recruit.ts defIsTribe / hasRunTribe / syncRunTribes; packages/core/src/combat/minion.ts foldTribes; packages/ui/src/Recruit.tsx shopView and packages/ui/src/instView.ts (the Auras a card shows)' },
      { kind: 'owner-chat', ref: 'Owner ask 2026-12-21', quote: 'fix the Rune of Drakko buy aura display too' },
    ],
    contentIds: ['rune_drakko', 'drummer'],
    cardText: 'Get a **Drakko**. **Drakko** is a **Dragon** and a **Spirit** this game.',
    currentBehaviour:
      'Conforms (built with the rune, 2026-10-03). Until 2026-12-21 the Shop card, and the Undead Aura shown on the board and '
      + 'in hand, did not read a type the run gave a card, so its Auras were paid and not shown. No player could meet it: the rune gives '
      + 'Dragon and Spirit, which have no buy Aura (Undead and Beast do).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeDrakko.test.ts', 'packages/ui/src/goldenOfferStats.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-RUNESLOT-02',
    title: 'Duplication copies the first Epic rune you select, and says so',
    statement:
      'Duplication reads "Copy the first Epic Rune you select." The next Epic rune the player buys after '
      + 'owning it is applied a second time and held as a second rune; Duplication is spent on that buy. A Basic buy '
      + 'never spends it, and later Epic buys are not copied. The Duplication badge stays in the rack; it does not turn '
      + 'into the copy.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-06 (runeforge heroes UI)', quote: "the basic runeforge selection was rune of duplication, which then duplicated guardian's turn 8 rune which is fine. but we need to change the text to say copy the first epic rune you select" },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_duplication; packages/ui/src/questText.ts runeDuplication; packages/sim/src/reducer.ts buyRune (runeDuplication && runeforgeEpic)' },
    ],
    contentIds: ['rune_duplication'],
    cardText: 'Copy the **first Epic Rune** you select.',
    currentBehaviour: 'Conforms. The mechanic was already "the first Epic bought after it" (GAME-RULES); the text changed 2026-10-06 from "After you forge your Epic Rune, this transforms into a copy of it".',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeforgePowerSlot.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-COFFERS-EVERY-EOT-01',
    title: 'Coffers raises max Gold on EVERY End of Turn, above the cap',
    statement:
      'Coffers reads "End of Turn: increase your maximum Gold by 1." Every End of Turn adds +1 max Gold '
      + 'per copy on top of the natural curve, so after N End of Turns the player has exactly N more max Gold than a '
      + 'run without it, before and after the natural 10. A raise is never eaten by the turn-start growth toward the '
      + 'cap. Its Gold-pill beat plays each End of Turn and its badge prints the running total. The same holds for '
      + 'every other "raise your maximum Gold" grant (Bone Taxer, Soulsman, Soul Taxes): all of them land in '
      + 'the above-the-cap channel (`maxGoldBonus`), never the natural `maxEmbers` curve.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-06', quote: 'rune of the coffers only triggered once - it should trigger every end of turn' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts applyEndOfTurn (runeCoffers) + makeContext grantMaxGold; packages/sim/src/reducer.ts settleCombat (playerMaxGoldGain); packages/ui/src/runeTally.ts rune_coffers' },
    ],
    contentIds: ['rune_coffers', 'bonetaxer', 'soulsman', 'rune_soul_taxes'],
    cardText: '**End of Turn:** increase your **maximum Gold** by **1**.',
    currentBehaviour:
      'Conforms (2026-10-06). The rune wrote `maxEmbers`, the natural curve, and the turn-start growth '
      + '`max(maxEmbers, min(cap, maxEmbers + 1))` swallowed any raise that pushed it into the cap, so near 10 it only '
      + 'pre-spent growth the player got anyway and looked like it had fired once (the Nadja 2026-07-22 class). It now '
      + 'writes `maxGoldBonus`, like Robin x Time, Gold Font and Nadja.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeCoffersEveryEot.test.ts', 'packages/ui/src/runeCoffersTally.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-DEEP-EVERY-01',
    title: 'Deep pays a Tier 7 minion on purchase, then again every 2 turns, with a live countdown',
    statement:
      'Deep reads "Get a random Tier 7 minion. Repeat every 2 turns." The first minion lands the moment '
      + 'the rune is bought; the next turn setup pays nothing, and the one after pays again (one per copy held). The '
      + 'cadence is the `every` param on the reward, counted from the purchase; the Runeforge badge shows the x/2 turns '
      + 'countdown. A run that armed the Deep before the cadence existed keeps paying every turn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner balance batch 2026-10-07', quote: 'Get a random Tier 7 minion. Repeat every 2 turns.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_deep (every: 2); packages/sim/src/reducer.ts runeDeep reward + turn setup (runeDeepTick); packages/ui/src/runeTally.ts rune_deep' },
    ],
    contentIds: ['rune_deep'],
    cardText: 'Get a random **Tier 7** minion. Repeat every **2 turns**.',
    currentBehaviour: 'Conforms (2026-10-07). Was every Start of Turn (owner 2026-09-23).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balanceBatch1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-RUNE-EQUIP-01',
    title: 'A rune can own an Equipment: held for the rest of the run, with no body behind it',
    statement:
      "A `runeEquip` rune (Dragon's Egg, Wise Armory) grants its Equipment the moment it is "
      + "bought, with its own charge ready, and the Start-of-Turn rebuild re-grants it every turn after the board's "
      + "Equipment (`RunState.runeEquipment`, `sourceKind: 'rune'`, empty `sourceUids`). It obeys every Equipment rule "
      + 'unchanged: one own activation a turn, the shared bonus pool, the cost reductions, Amplified. A rune is never '
      + 'gilded, so the entry is plain. A second copy of the rune collapses into the one entry. Buying it plays the '
      + 'full equip animation a minion equip plays, started from the rune badge in the rune rack (owner ruling on PR #1972).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Dragon runes)', quote: "Equip Dragon's Egg (2): Discover a Dragon." },
      { kind: 'code', ref: 'packages/sim/src/equipment.ts grantRuneEquipment / syncRuneEquipment / rebuildEquipment; packages/sim/src/reducer.ts applyQuestRewardInner runeEquip' },
    ],
    contentIds: ['rune_dragons_egg', 'rune_wise_armory'],
    cardText: "**Equip Dragon's Egg (2):** Discover a **Dragon**.",
    currentBehaviour: 'Conforms (2026-10-07, new primitive).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-SHOUT-METER-PAYLOADS-01',
    title: 'Shout-meter runes that buff a tribe or grant a named card pay on combat Shouts too',
    statement:
      'The "when you trigger N Shouts" meters are one counter across both phases. Echoing Shouts (every '
      + 'Shout: your Dragons +3/+2) pays your Dragons on the board and in hand, permanently, in the Shop; on a combat '
      + 'Shout fire it pays the living Dragons +3/+2 for that fight, the moment the Shout fires (the Drake Skull '
      + 'and Starsong combat rule). Whelps (3 Shouts: a Brood Whelp) pays the Whelp into the hand mid-fight '
      + 'like the Chorus. A triggered Shout counts as a Shout (each fire ticks the meter once).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Dragon runes)', quote: 'When you trigger a Shout, give your Dragons +3/+2.' },
      { kind: 'owner-chat', ref: 'Owner ruling on PR #1972 (2026-10-07)', quote: 'Echoing Shouts in combat = that fight only' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts shoutMetersFor; packages/core/src/combat/simulate.ts the battlecryTriggered shout-meter handler (grantCards / buff)' },
    ],
    contentIds: ['rune_echoing_shouts', 'rune_whelps'],
    cardText: 'When you trigger a **Shout**, give your **Dragons +3/+2**.',
    currentBehaviour: 'Conforms (2026-10-07). The owner confirmed on PR #1972 that the combat payout lasts that fight only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-WHELPS-NO-BROOD-01',
    title: "Rune of the Whelps: a Brood Whelp's Shout never counts",
    statement:
      "The Whelps meter (\"When you trigger 3 Shouts, get a Brood Whelp\") never counts a Shout fired by a Brood Whelp, in the Shop or in combat: every fire of it is left out (a played Whelp, a Drakko repeat, a re-fire by another effect). Every other Shout still counts, and every other Shout tracker (quests, other runes) still counts the Whelp's Shout. The rune says \"(Doesn't count Brood Whelps)\".",
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11', quote: "whelps rune needs to not count brood whelp triggers. add (Doesn't count brood whelps) to it." },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_whelps exceptShoutsFrom; packages/sim/src/recruit.ts advanceRuneThresholds + shoutFireCount (lastShoutFiresBy); packages/core/src/combat/simulate.ts the battlecryTriggered shout-meter handler' },
    ],
    contentIds: ['rune_whelps'],
    cardText: "When you trigger **3 Shouts**, get a **Brood Whelp**. (Doesn't count Brood Whelps)",
    currentBehaviour: 'Conforms (fixed 2026-12-11). Before the fix each Brood Whelp played fed the meter that paid the next one.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-12-11' },
  },
  {
    id: 'R-VOICEKEEPER-COPY-01',
    title: 'Voicekeeper: every third Dragon sold returns a PLAIN copy of one of those three',
    statement:
      'Each Dragon sold (board or hand; All-types bodies count) ticks the meter. On the third, one of the three sold '
      + 'since the last payout is picked off the run cursor and a plain copy (base stats, never gilded) goes to hand, '
      + 'the copy rule of the Voicekeeper minion and Collector. A second copy of the rune pays one more copy.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Dragon runes)', quote: 'When you sell 3 Dragons, get a copy of one.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts settleMinionSale (runeVoicekeeper)' },
    ],
    contentIds: ['rune_voicekeeper'],
    cardText: 'When you sell **3 Dragons**, get a copy of one.',
    currentBehaviour: 'Conforms (2026-10-07). Plain copy is the judgement call, flagged to the owner.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-FIREBIRD-CAST-01',
    title: 'Firebird casts Dragonflame on every Shout you trigger, in the Shop and in combat',
    statement:
      'Firebird ("When you trigger a Shout, cast Dragonflame") hears every friendly Shout fire in both phases, real '
      + 'time: a played Shout, a re-fired Shout, a combat Shout. Each fire casts Dragonflame through the real '
      + 'cast pipeline (`castSpell` / `castNamedSpellInCombat`), so it is a counted spell cast that wakes spell '
      + 'watchers. A gilded Firebird casts twice.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Dragon runes)', quote: 'When you trigger a Shout, cast Dragonflame' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts onBattlecryCastNamedSpell; packages/core/src/effects/factories.ts + packages/sim/src/recruit.ts the two dispatch wrappers' },
    ],
    contentIds: ['d2_firebird', 'rune_flaming_dragon'],
    cardText: 'When you trigger a **Shout**, cast **Dragonflame**.',
    currentBehaviour: 'Conforms (2026-10-07).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/dragonRunes1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-BEAST-PLAY-METER-01',
    title: "The Beast-play runes count Beasts PLAYED from hand; Gator's Bite buffs board Beasts only",
    statement:
      "Actioned Beasts and Gator's Bite share the `playBeast` threshold meter, ticked only at the "
      + '`playCard` chokepoint: a Beast played from hand (Gilded included) is one tick; a Beast summoned by a Shout, a '
      + 'token, or a card reaching the hand is not a play. Play is a Shop action, so there is no combat half. Actioned '
      + 'Beasts pays every 5th play with a random buyable Beast at or below the shop tier, and the remainder banks '
      + "across turns (badge x/5). Gator's Bite pays every play: the Beasts on your BOARD (the played Beast included, "
      + 'it has landed) gain +6/+6 permanently; Beasts in hand do not. Each copy held is its own meter, so two copies '
      + 'pay twice.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Beast runes)', quote: 'When you play 5 Beasts, get a random Beast.' },
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Beast runes)', quote: 'When you play a Beast, give your Beasts +6/+6.' },
      { kind: 'owner-chat', ref: 'Owner ruling on PR #1974 (2026-10-07)', quote: "Gator's Bite should not reach hand" },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts playCard (playBeast tick) + payRuneThresholdInner (tribeBoard target)' },
    ],
    contentIds: ['rune_actioned_beasts', 'rune_gators_bite'],
    cardText: 'When you play a **Beast**, give your **Beasts +6/+6**.',
    currentBehaviour: "Conforms (2026-10-07). Owner-confirmed on PR #1974: Gator's Bite is board-only and should NOT reach hand; the played Beast is included; a Gilded play is one play and a Shout-summoned Beast is not a play.",
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/beastRunes1007.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-SUNPONY-SPREAD-01',
    title: "Sunpony is Sunmane Herald's spreading Rally with the rune as the source",
    statement:
      'Combat only (an attack is a combat event). Whenever a friendly Beast attacks (each swing), after its own Rally, '
      + 'ALL your Beasts, the attacker included, gain +1 Attack per copy held for this fight, bank it as spread-Rally '
      + "value, and get Sunmane Herald's spreading Rally if they lack it (so a carrier later passes on what it banked, to "
      + 'your other Beasts, exactly as a Sunmane-fed Beast does). It runs through the SAME arena body as Sunmane '
      + '(`rallySpreadTribeBuff` with `fixed` + `includeSelf`): a Gilded attacker does not double it, and a body holds at '
      + "most one copy of the spread Rally whichever source grafted it. Beside a real Sunmane both fire: Sunmane's own "
      + 'Rally (+3 plus its bank to the OTHER Beasts) and the rune (+1 to every Beast), and the banks stack EXACTLY '
      + "additively: each Beast's bank with both equals its bank with the rune alone plus with Sunmane alone. The one-graft "
      + 'dedupe never drops a bank. Nothing carries out of the fight.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner batch 2026-10-07 (Beast runes)', quote: "this should copy sunmane's effect, except it comes from a rune" },
      { kind: 'owner-chat', ref: 'Owner question on PR #1974 (2026-10-07)', quote: 'okay but it stacks appropriately still?' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts rallySpreadTribeBuff (fixed / includeSelf); packages/core/src/combat/simulate.ts performAttack (runeSunpony)' },
    ],
    contentIds: ['rune_sunpony', 'b2_sunmane'],
    cardText: "When a **Beast** attacks, give all of your **Beasts +1 Attack** and this Rune's effect.",
    currentBehaviour: "Conforms (2026-10-07). Owner-confirmed on PR #1974: the attacker is buffed, the rune spreads Sunmane's Rally (not its own trigger), and both fire beside a real Sunmane. With both, every bank is exactly the rune's plus Sunmane's (pinned against a reference model).",
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/sunponyRune.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-SCRIPTURE-01',
    title: 'Shared Scripture: the first Shop spell your side casts in combat, from ANY caster, fires the left-most Shout and Rally',
    statement:
      'Combat only, once per fight per side (the latch resets every combat). The first Shop spell (R-SHOPSPELL-01: a '
      + "spell from the set's Shop-spell pool or a card-minted Tower Shield / Clue; never a Ruby, a Gift, or a token spell) cast by your side "
      + 'in combat, by ANY caster (a minion Rally or Echo, an ally-attack trigger, a rune, a repeat), fires the left-most '
      + 'minion that HAS a Shout and the left-most minion that HAS a Rally (two different bodies when they differ). The '
      + 'Shout is a real Shout (R-SHOUT-TRIGGER-01, Battlecry multipliers folded); the Rally is a forced Rally '
      + '(R-RALLY-FORCED-01, Rally multipliers folded). One fire of each per copy held. It works for a served enemy '
      + "board the same way, and only that side's own casts spend it. The rune hears casts at the shared per-cast "
      + 'chokepoint (`spellResolved`), so no caster can bypass it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-07 (Rune of Shared Scripture)', quote: 'this rune is not working at all, can you please branch off and fix this?' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts spellResolved -> sharedScripture (was a resolveCombatSpellCast-only hook that castRepeat / random-stat-spell casters never reached)' },
    ],
    contentIds: ['rune_shared_scripture'],
    cardText: 'The first **Shop spell** cast by your warband in combat triggers your left-most **Shout** and **Rally**.',
    currentBehaviour: 'Conforms (2026-10-07). Before the fix it only heard casters that went through resolveCombatSpellCast (Sporebat, Quil, Badgington, Dragonflame), so Growth / Lantern of Souls / Staff of Guel / random-stat-spell casts never fired it.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeSharedScripture.test.ts', 'packages/sim/src/runeBatch4T4.test.ts'], lastVerifiedAt: '2026-10-07' },
  },
  {
    id: 'R-RUNE-FORGEFIT-01',
    title: 'The Runeforge guarantee is tribe-aligned: a board with a tribe at the fit threshold is always offered a rune of that tribe',
    statement:
      'When the board holds a tribe at the board-fit threshold of the forge (R-RUNE-03: 2 at a Basic forge, 3 at an Epic '
      + 'forge, All types count as one of every tribe), the ONE guaranteed offer slot is a rune of one of those '
      + 'tribes whenever the eligible pool has one. A rune that only shares a MECHANIC tag (a Demon rune whose text '
      + 'says "summon") does not satisfy it. The tribe of a rune is its tribe gate (`tribes`) plus any tribe word in its '
      + 'text, so a gated rune that never prints the tribe word (Baal, Chimerus, Whelps) '
      + 'counts, both for the guarantee and for the pivot discount (a fitting rune is never discounted). A board with '
      + 'no tribe at the threshold has no guarantee at all (owner 2026-12-10: the mechanic guarantee is removed, R-RUNE-03).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-08 (4 Dragons + 3 Dwarves at the Epic forge, offered Broodpit / Wild Hunt / Food Chain / Gemstorm)', quote: 'he should have at least 1 rune that is tribe aligned here for one of those' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts runeFitTags / drawRuneOffer (tribe tags only since 2026-12-10)' },
    ],
    contentIds: [],
    currentBehaviour: 'Conforms as of 2026-10-08. Before, the guarantee accepted any tag overlap: mechanic tags are presence tags, so a Dragon/Dwarf board already "matched" a Demon summon rune and the swap never fired (Epic 4 Dragon + 3 Dwarf boards saw no Dragon or Dwarf rune in about 33% of forges), and gate-only tribe runes were not tribe runes to the forge at all.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeforgeTribeFitGuarantee.test.ts', 'packages/sim/src/runeforgeClockEpicBoardfit.test.ts'], lastVerifiedAt: '2026-10-08' },
  },
  {
    id: 'R-RUNE-CONDUIT-COMBAT-01',
    title: 'Conduit bounces combat Rubies too; a permanent Ruby bounces permanently, with the ruby-bounce cue',
    statement:
      'Conduit ("Your Rubies all bounce an additional time") is cross-phase: every Ruby CAST in combat on a side '
      + 'holding it (either side, a served enemy board included) hops once more per copy held to a random OTHER living '
      + 'friendly minion, carrying the whole cast (one hop per cast, the same granularity as the Shop half). The hop is '
      + 'stats only (no watchers, so it never re-bounces) and INHERITS the permanence of the landing Ruby: a Boulderdash / Korn / '
      + 'Blazer "permanent Ruby" (or any Ruby made permanent by Engraving Gems) bounces PERMANENTLY and carries back '
      + 'to the Shop card of the hop target as a Ruby at settle, while the hop of a plain combat Ruby stays combat-only. Every hop is a '
      + '`buff` event stamped `ruby` + `bounce`, so combat plays the same `ruby-bounce` ribbon the Shop plays, in the beat the '
      + 'hop happens, and the rune badge bursts off a `questTrigger` (`runeConduit`).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-16 (Rune of the Conduit + Boulderdash)', quote: 'rune of the conduit should work in combat, and for a case of boulderdash, those rubies that bounce should be permanent. show the bounce animation in combat when it happens.' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts playRubyOn (the Conduit hop); packages/sim/src/reducer.ts questCombatMods (runeConduit copy count)' },
    ],
    contentIds: ['rune_conduit', 'k_boulderdash'],
    cardText: 'Your **Rubies** all bounce an additional time.',
    currentBehaviour: 'Conforms as of 2026-10-16. Before, the rune was read only by the Shop (`fireOnRubyPlayed`); combat never received it, so no combat Ruby bounced and nothing carried back.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/core/src/combat/runeConduitCombat.test.ts', 'packages/sim/src/runeConduitCombat.test.ts', 'packages/ui/src/choreo/conduitCombatBounce.test.ts'],
      lastVerifiedAt: '2026-10-16',
    },
  },
  {
    id: 'R-RUNE-LIVE-TEXT-01',
    title: 'A self-improving rune prints its CURRENT value on every surface, ticking mid-fight; the growth is permanent',
    statement:
      'A rune whose text improves ITSELF prints the number it will produce right now, in place of the authored base, '
      + 'wherever its text shows: the rack badge and the hero-slot rune in the Shop, the same badge in combat (advancing '
      + 'with each trigger the replay has shown, so Wild Hunt reads +2 more after every Beast attack), the '
      + 'Runeforge offer, the foe\'s badge (its snapshot value, advanced by its own triggers), the scout card, a spectated '
      + 'seat, and the stored records (match details, Career, Recent Games, the leaderboard, Versus match stats) at the '
      + 'value the run had. The base reads only when nothing has grown (or on a record older than the value). Wild Hunt\'s '
      + 'combat growth carries back to the run at settle ("improve this by 2 permanently") and the next fight resumes from '
      + 'it. Covered: Wild Hunt, Packcraft, Beastial Swarm, Seasoned Ledger, Compounding Wages, the Wheel, the Baller.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-10-16 (Rune of the Wild Hunt tooltip screenshot)', quote: 'this rune should show the current value in real time' },
      { kind: 'code', ref: 'packages/sim/src/runeLiveState.ts (the value); packages/ui/src/runeText.ts liveRuneText (the text); packages/ui/src/choreo/triggerCounts.ts runeProgress (the mid-fight fold)' },
    ],
    contentIds: ['rune_wild_hunt', 'rune_packcraft', 'rune_beastial_swarm', 'rune_seasoned_ledger', 'rune_compounding_wages', 'rune_wheel', 'rune_baller'],
    cardText: 'When a **Beast** attacks, give it **+2 Attack** and improve this by **2** permanently.',
    currentBehaviour: 'Conforms as of 2026-10-16. Before, every rune surface printed the authored `rune.text`, so a grown Wild Hunt still read +2 Attack (only a few runes had a separate tally pill, and none rewrote the text).',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/runeLiveState.test.ts', 'packages/ui/src/runeLiveText.test.tsx'],
      lastVerifiedAt: '2026-10-16',
    },
  },
  {
    id: 'R-RUNE-COMBAT-FLASH-01',
    title: "Every rune's badge bounces the moment its effect fires in combat, Basic and Epic, on both sides, coalescing rapid repeats",
    statement:
      'When a rune\'s combat effect fires (a `questTrigger` the engine logs on the step it happens), that rune\'s badge '
      + 'bounces on the replay beat that shows it: the player\'s rack badge and the foe\'s badge beside its portrait alike. '
      + 'This holds for every rune whose flag the engine logs, Epic as well as Basic (the flag to badge map scans both '
      + 'lists, and a flag two runes share pulses both), and for the runes whose live payout used to log nothing (the '
      + 'Grim Toast and Soul Furnace live Aura buffs, the Zoo\'s scaled Beardsley grant). A rune that only grants a '
      + 'minion an ability (Aggressive Golems) is shown by that minion, and a Shop-only or passive rune has no combat fire. '
      + 'The bounce is one-shot and compositor-only (transform and opacity): a new fire restarts it rather than stacking, '
      + 'and the badge burst books at most one queued behind the one playing, so a rune that fires on every attack never '
      + 'piles up animations. The marker events change no combat result.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-16 (found while fixing #2128: Epic runes never bounce or flash in combat)', quote: 'look into this' },
      { kind: 'code', ref: 'packages/content/src/questFlags.ts badgeIdsForCombatFlag; packages/ui/src/choreo/triggerCounts.ts (triggerCounts, badgePulsesFromProgress); packages/ui/src/CombatOpponent.tsx; packages/ui/src/runeTriggerFx.ts bookBurst' },
    ],
    contentIds: ['rune_wild_hunt', 'rune_grim_toast', 'rune_soul_furnace', 'rune_zoo', 'rune_overflow', 'rune_crowded_crypt'],
    cardText: 'When a **Beast** attacks, give it **+2 Attack** and improve this by **2** permanently.',
    currentBehaviour: 'Conforms as of 2026-10-16. Before, the flag to badge map read only the Basic rune list, so 54 Epic runes (the Wild Hunt among them) never bounced in combat, and the foe\'s rune badges had no pulse at all. From 2026-12-28 the bounce of the player\'s own badge is part of its effect (R-FX-RUNE-LOOKS-01); the foe\'s keeps its pulse.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/choreo/runeCombatFlash.test.ts', 'packages/core/src/combat/set3RuneDesignT1.test.ts', 'packages/core/src/combat/set3RuneDesignT4.test.ts', 'packages/sim/src/beastBatchAug12.test.ts'],
      lastVerifiedAt: '2026-10-16',
    },
  },
  {
    id: 'R-HAND-RUNE-TURN-01',
    title: 'A rune grant can push the hand past 10 only at the moment a rune is acquired',
    statement:
      'The hand holds 10 cards. Only the cards granted AS PART OF acquiring a rune may push the hand past 10: the '
      + 'Runeforge pick (or a rune granted to you by a reward) and that rune\'s own on-acquire reward, so the pickup '
      + 'reward is never lost. The hand may hold 20 while the Runeforge is open. Every later rune grant, on the same turn '
      + 'or any other (an End of Turn or Start of Turn faucet, a meter, a trigger, combat, a delayed repeat), respects the '
      + '10-card cap like any other card source: with a full hand it gets nothing. Cards already over the cap are kept; '
      + 'the cap only limits adding. Quest reward cards still over-cap at any time.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report, 2026-10-20', quote: 'the extending of the hand past 10 cards should only happen on turns where a rune is acquired, not from rune sources on every turn.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-21, on the 2026-10-20 whole-turn window', quote: 'seems fine, but whole turn shouldnt count, only the moment when rune is selected/rewards granted i think' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-08-04 (the rune-turn hand grace, cited in handCap)', quote: 'at the start of rune turns the player should be allowed to have up to 20 cards only one time' },
      { kind: 'code', ref: 'packages/sim/src/state.ts runeGrantOverflow + withRuneAcquisition (a scoped flag around the acquisition; the retired runeAcquiredWave field is ignored on old saves); reducer.ts buyRune / grantRune reward / devGrant / godGrantRune; every rune grant call site in recruit.ts / reducer.ts / starform.ts' },
    ],
    contentIds: ['rune_deep', 'rune_foundry', 'rune_meteor_shower', 'rune_last_rites', 'rune_collector', 'rune_strange_caravan'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-20 and NARROWED 2026-10-21: every rune grant passed the earned-reward overflow '
      + 'unconditionally, so a per-turn rune faucet grew the hand past 10 on every turn of the run. 2026-10-20 limited it '
      + 'to the turn a rune was acquired (`runeAcquiredWave`); 2026-10-21 limits it to the acquisition itself: '
      + '`withRuneAcquisition` wraps only the rune\'s reward application, so an End of Turn drip or trigger later that '
      + 'same turn no longer over-caps.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/handCapRuneMoment.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGON-RUNES-BASIC-01',
    title: 'The Set 3 Basic Dragon runes: Whisper, Shop Spell and Dragon-attack triggers in both phases',
    statement:
      'The eleven Set 3 Basic Dragon runes are Dragon-gated, Set 3 only, and each copy held pays its own share. '
      + 'Runic Primer gets 2 Runebinds when acquired and at every Start of Turn; it is a rune source, so the Whisper tier '
      + 'gate applies. Loose Tongues pays a random Whisper (your tier and below) for every Dragon played from hand. Clear Voices'
      + ' counts DISTINCT Whispers cast from hand this turn and pays 2 Gold on the third, once per turn. Spell-Fed Scales'
      + ' hears every Shop Spell cast (any caster, both phases) and gives a random friendly Dragon +6/+7. Borrowed Flame'
      + ' hears every Whisper cast that lands on a friendly Dragon (from hand, Whisp, Whaloo): the Dragon gains the '
      + 'current value, then the value improves by 1 (Mastery doubles the improve); the improve is permanent and real time. '
      + 'Spell Tempering counts every Whisper cast in a running meter and every 4th raises your spell power +1/+1. Open Treasury'
      + ' copies the first spell you buy each turn. Deep Breaths: each of the first 2 friendly Dragon swings each '
      + 'combat casts Growth. Defiant Wings is a Start of Combat rune (Twilight repeats it): 2 random friendly Dragons '
      + '+3/+6 and Ward. Final Utterance: Avenge (4), a random Whisper and a random Shop Spell. Ember Inheritance: the '
      + 'first friendly Dragon WITH an Echo to die each combat gives its Attack to the left-most living friendly Dragon. '
      + 'Buffs are permanent in the Shop and combat-only in combat.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content ask 2026-10-21 (Set 3 Dragon runes, Basic tier)', quote: 'Whenever you cast a Whisper on a Dragon, give it +1/+1 and improve this.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22; names take the Rune of prefix; costs come from the draft doc' },
      { kind: 'code', ref: 'packages/sim/src/dragonRunesBasic.ts (Shop halves); packages/core/src/combat/simulate.ts "SET 3 DRAGON RUNES" (combat halves); content packages/content/src/runes.ts' },
    ],
    contentIds: ['rune_runic_primer', 'rune_loose_tongues', 'rune_clear_voices', 'rune_spell_fed_scales', 'rune_borrowed_flame', 'rune_spell_tempering', 'rune_open_treasury', 'rune_deep_breaths', 'rune_defiant_wings', 'rune_final_utterance', 'rune_ember_inheritance'],
    currentBehaviour: 'Conforms as of 2026-10-21 (new content). The interpretations listed in docs/devlog/2026-10-21-set3-dragon-runes-basic.md: owner approved the readings 2026-10-22 (costs follow docs/set3-dragon-rune-draft-30.md). The same day the owner reversed the "Rune of" prefix for every rune (R-RUNE-NAME-01), so these names are bare too.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set3DragonRunesBasic.test.ts', 'packages/core/src/combat/set3DragonRunesBasic.test.ts'],
      lastVerifiedAt: '2026-10-21',
    },
  },
  // ── Set 3 Dragon runes, Epic A (owner 2026-10-21) ──
  {
    id: 'R-DRAGONRUNE-A-01',
    title: 'War Council: Start of Combat, Runebind on 3 different random Dragons',
    statement:
      'Combat only (a Start of Combat rune; Twilight repeats it with the other passes). Three DIFFERENT random living '
      + 'friendly Dragons (every Dragon when there are fewer; none = nothing), seeded draws, each takes one real combat '
      + 'Runebind cast with the rune as the caster: counted as a spell cast, repeated by Queen Morro, echoed by Whisp, '
      + 'copied by Tamby, its stats combat-only (R-BUFF-PERM) and its improve permanent and real time, so each cast reads '
      + 'the live value and the next lands bigger. All-types bodies count as Dragons. Per copy held: another round of 3, '
      + 're-drawn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'Start of Combat: Cast Runebind on 3 random Dragons.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the Start of Combat rune pass, runeCastRunebind); packages/core/src/effects/factories.ts castWhisperInCombat' },
    ],
    contentIds: ['rune_war_council', 'w4_runebind'],
    cardText: '**Start of Combat:** Cast **Runebind** on **3** random **Dragons**.',
    currentBehaviour: 'Conforms (2026-10-21, new). Flagged readings (devlog 2026-10-21-set3-dragon-runes-epic-a): owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGONRUNE-A-02',
    title: 'Growing Inferno: every friendly Dragon attack casts Growth',
    statement:
      'Combat only (the text says "in combat"). Every swing of a friendly Dragon, after its own Rally, casts Growth once '
      + 'per copy held, the rune as the caster (an ungilded stand-in for the attacker, so a Gilded Dragon does not double '
      + 'it). A real cast: counted, repeated by Queen Morro, at Growth\'s live value (spell power, Living Growth). '
      + 'The buffs are combat-only (R-BUFF-PERM). No cap.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'Dragon attacks in combat cast Growth.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts performAttack (runeGrowingInferno) + runeGrowingInferno()' },
    ],
    contentIds: ['rune_growing_inferno', 'growth'],
    cardText: '**Dragon** attacks in combat cast **Growth**.',
    currentBehaviour: 'Conforms (2026-10-21, new). Flagged readings (devlog 2026-10-21-set3-dragon-runes-epic-a): owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGONRUNE-A-03',
    title: "From-hand play meters: the Secret Exchange counts Whispers, the Wyrm's Hoard counts Shop spells, both every 3",
    statement:
      'Two `runeThreshold` meters tick once per CARD the player casts from hand, after it resolves: `whisperFromHand` for '
      + 'a Whisper, `shopSpellFromHand` for a Shop spell (never a Whisper, Gift, Ruby, token or reward spell). A Yazzus or '
      + 'Nimbus repeat is the same play; a rune\'s, minion\'s, Equipment\'s or Whisp\'s cast is not a hand cast. Both bank '
      + 'their remainder across turns and pay EVERY 3 (the counting-rune convention), each copy held its own meter. Rune '
      + 'of the Secret Exchange opens a Shop-spell Discover (the run\'s Shop spells up to your tier); Wyrm\'s '
      + 'Hoard raises spell power +1/+1 for the rest of the run. Shop only: nothing is cast from hand in combat.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'After you cast 3 Whispers from hand, Discover a Shop spell.' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'After you cast 3 Shop spells from hand, permanently improve your Shop spells by +1/+1.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts noteHandCastPlay + payRuneThresholdInner (discoverSpell); packages/sim/src/reducer.ts hand-play paths' },
    ],
    contentIds: ['rune_secret_exchange', 'rune_wyrms_hoard'],
    cardText: 'After you cast **3 Whispers** from hand, **Discover** a **Shop spell**.',
    currentBehaviour: 'Conforms (2026-10-21, new). "Every 3" (repeating) is the agent reading of "After you cast 3"; owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGONRUNE-A-04',
    title: 'Runebound Brood: every Drake Pup you summon casts Runebind on itself, both phases',
    statement:
      'A Drake Pup arriving on your side (a Seed Echo, a copy, a return; combat or Shop) casts Runebind on itself once per '
      + 'copy held, after its own arrival watchers, the rune as the caster: a real Whisper cast (counted, Whisp-echoed, '
      + 'Runebind improves). In combat its stats are combat-only; in the Shop they follow the Whisper rule (temporary, '
      + 'removed at your next Start of Turn).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'Drake Pups you summon cast Runebind on themselves.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts summonEntryEffects (runeRuneboundBrood); packages/sim/src/recruit.ts runeboundBroodShop' },
    ],
    contentIds: ['rune_runebound_brood', 'd3_drakepup', 'w4_runebind'],
    cardText: '**Drake Pups** you summon cast **Runebind** on themselves.',
    currentBehaviour: 'Conforms (2026-10-21, new). Flagged readings (devlog 2026-10-21-set3-dragon-runes-epic-a): owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGONRUNE-A-05',
    title: 'Unbroken Scales: a side-wide 2 per combat; each Dragon Ward loss pays +10/+10, then the Ward re-forms',
    statement:
      'Combat only. The first 2 times any friendly Dragon loses Ward in a fight (a SIDE-WIDE budget across all your '
      + 'Dragons, not per body, so a Rise or Rebirth return does not refill it; R-RETURN-RESET-01 resets per-body limits '
      + 'only), that Dragon gains +10/+10 (combat-only) and Ward again. A Resilient Ward downgrade is not a loss. Two '
      + 'copies: still 2 fires, each +20/+20. Presentation: the break, then the buff, then the Ward re-forms on its own '
      + 'beat (Foamguard\'s three beats, R-DWARF-1021-03), because the re-formed Ward carries the rune\'s effect key.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'The first 2 times your Dragons loses Ward each combat, give it +10/+10 and Ward.' },
      { kind: 'owner-chat', ref: 'Owner brief 2026-10-21', quote: 'a side-wide counter, 2 per combat across all your Dragons (not per Dragon)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the runeUnbrokenScales onLoseDivineShield listener, UNBROKEN_SCALES_KEY); packages/ui/src/choreo/clashOrder.ts isWardReform' },
    ],
    contentIds: ['rune_unbroken_scales'],
    cardText: 'The first **2** times your **Dragons** lose **Ward** each combat, give it **+10/+10** and **Ward**.',
    currentBehaviour: 'Conforms (2026-10-21, new). Copies multiply the buff, not the budget (agent call; owner approved the readings 2026-10-22).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-DRAGONRUNE-A-06',
    title: "Runic Transposition: a Whisper's Health on a Dragon also lands as Attack, on top of its own Attack",
    statement:
      'Both phases. A Whisper cast on a Dragon (from any source: hand, Whisp, a rune, Whaloo) that gives Health also '
      + 'gives Attack equal to that Health, ADDED to the Attack it already gives (a +2/+3 Whisper gives +5/+3), per copy '
      + 'held. The extra Attack is part of the Whisper\'s own grant: temporary with it in the Shop (a Hum keeps it with '
      + 'it) and combat-only in combat. Non-Dragons and Health-less Whispers are untouched.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'owner-chat', ref: 'Owner Set 3 Dragon rune batch 2026-10-21 (Epic)', quote: 'if it already gives attack it still gains the health as attack bonus' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts runicTranspositionAttack (whisperBuffTarget); packages/core/src/effects/factories.ts castWhisperInCombat' },
    ],
    contentIds: ['rune_runic_transposition'],
    cardText: '**Whispers** that give a **Dragon** Health also give it that much **Attack**.',
    currentBehaviour: 'Conforms (2026-10-21, new). Flagged readings (devlog 2026-10-21-set3-dragon-runes-epic-a): owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicA.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  // ── SET 3 DRAGON RUNES, EPIC B (owner 2026-10-21): the four Whisper Epics. ──
  {
    id: 'R-RUNE-LASTING-WORDS-01',
    title: 'Lasting Words: the first Whisper cast from hand on each Dragon each turn is permanent',
    statement:
      'The first Whisper you cast FROM HAND on each Dragon each turn keeps everything that cast added: its stats, its '
      + 'Whisper keyword (Bait\'s Taunt, Warding Call\'s Ward) and its Seed stacks, exactly as Hum keeps one. Each Dragon '
      + 'has its own latch, re-armed at the turn flip, so three Dragons can each keep one. A Yazzus or Opened Vault repeat '
      + 'is a second cast, so only the first is kept. A copy cast by anything else (Twin Tongues, Whisp, Tamby\'s copy, a '
      + 'combat cast) is not from hand and is never kept. The first cast spends the latch even if it had nothing to keep '
      + '(Ripple). A duplicate copy cannot deepen it and pays the sweetener.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content ask 2026-10-21 (Set 3 Dragon runes)', quote: 'The first Whisper you cast from hand on each Dragon each turn is permanent.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'code', ref: 'packages/sim/src/whisper.ts castWhisperFromHand; packages/sim/src/recruit.ts keepWhisperCastDelta (shared with Hum); reducer.ts Whisper branch + turn-flip clear of lastingWordsUsedThisTurn' },
    ],
    contentIds: ['rune_lasting_words'],
    cardText: 'The first **Whisper** you cast from hand on each **Dragon** each turn is permanent.',
    currentBehaviour: 'Conforms as of 2026-10-21 (new). The flagged readings in docs/devlog/2026-10-21-set3-dragon-runes-epic-b.md: owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicB.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-RUNE-TWIN-TONGUES-01',
    title: 'Twin Tongues: a Whisper cast from hand also casts on one random other friendly Dragon',
    statement:
      'Each TARGETED Whisper cast from hand (the cast itself and each Yazzus or Opened Vault repeat) is cast again on one '
      + 'random other friendly Dragon it may legally land on, picked from the run seed, once per copy of the rune held. The '
      + 'copy is a full cast at the same multiplier: it counts as a spell cast and reaches Tamby, Whisp, Lorekeeping and '
      + 'Runebind\'s improve. It is cast by the rune, not from hand, so Lasting Words never keeps it and it never copies '
      + 'itself. No other Dragon: no copy. An untargeted Whisper (Well of Dragons, Clutch) is not cast on anything and is not copied.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content ask 2026-10-21 (Set 3 Dragon runes)', quote: 'Whispers cast from hand also cast on another friendly Dragon.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'code', ref: 'packages/sim/src/whisper.ts castWhisperFromHand / twinTonguesCopy (rngCursor pick, withCastActor rune caster, recordBounceFx hop)' },
    ],
    contentIds: ['rune_twin_tongues'],
    cardText: '**Whispers** cast from hand also cast on another friendly **Dragon**.',
    currentBehaviour: 'Conforms as of 2026-10-21 (new). The flagged readings in docs/devlog/2026-10-21-set3-dragon-runes-epic-b.md: owner approved the readings 2026-10-22. The copy is a real Whisper cast, so Runic Transposition (Epic A) applies to it too (tested 2026-10-22).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicB.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-RUNE-OPENED-VAULT-01',
    title: 'Opened Vault: a Jar of Secrets activation makes the next Whisper cast from hand cast twice',
    statement:
      'Buying it gets a Shush (whose Equip is Jar of Secrets). Each real Jar of Secrets activation arms one charge; only '
      + 'one can wait at a time, and it waits across turns until spent. The next Whisper cast from hand (targeted or not) '
      + 'spends it and resolves one more time on the same target, once per copy of the rune held, on top of any Yazzus '
      + 'repeat. A refused cast (no legal target) keeps the charge. A free Equipment fire (Dismantling) is not an activation.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content ask 2026-10-21 (Set 3 Dragon runes)', quote: 'Get a Shush. After you activate Jar of Secrets, your next Whisper cast from hand casts twice.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts activateEquipment (arms openedVaultArmed) + Whisper branch (spends it); packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_opened_vault', 'd3_shush'],
    cardText: 'Get a **Shush**. After you activate **Jar of Secrets**, your next **Whisper** cast from hand casts twice.',
    currentBehaviour: 'Conforms as of 2026-10-21 (new). The flagged readings in docs/devlog/2026-10-21-set3-dragon-runes-epic-b.md: owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicB.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-RUNE-BEQUEATHED-SECRETS-01',
    title: 'Bequeathed Secrets: the first Dragon sold each turn gives its Whisper stats to the left-most Dragon',
    statement:
      'The first Dragon you sell each turn gives its Whisper stat bonuses to your left-most remaining Dragon as a permanent '
      + 'buff, once per copy of the rune held. Its Whisper stat bonuses are the Whisper stats it carries right now: this '
      + 'turn\'s temporary Whisper stats plus every Whisper stat it kept for good (Hum, Lasting Words), tracked per minion '
      + 'as `whisperKept` (a triple sums the copies\'). Expired Whisper stats and other buffs do not count, and the '
      + 'inherited stats are a rune buff, not Whisper stats. The first Dragon sale spends the turn\'s charge even when it '
      + 'had no Whisper stats or no Dragon is left to receive them.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner content ask 2026-10-21 (Set 3 Dragon runes)', quote: 'The first Dragon you sell each turn gives its Whisper stat bonuses to your left-most Dragon permanently.' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (Set 3 Dragon rune PRs #2212-#2215)', quote: 'owner approved the readings 2026-10-22' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireOnMinionSold + whisperStatBonusesOf + keepWhisperCastDelta (records whisperKept); packages/sim/src/whisper.ts seedEchoMerge; docbot snapshotRegistry capture:whisperKept' },
    ],
    contentIds: ['rune_bequeathed_secrets'],
    cardText: 'The first **Dragon** you **Sell** each turn gives its **Whisper** stat bonuses to your left-most **Dragon** permanently.',
    currentBehaviour: 'Conforms as of 2026-10-21 (new). The flagged readings in docs/devlog/2026-10-21-set3-dragon-runes-epic-b.md: owner approved the readings 2026-10-22.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DragonRunesEpicB.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-RUNE-NAME-01',
    title: 'Rune names are bare: no "Rune of" prefix',
    statement:
      'Every rune shows just its name, with no leading "Rune of" or "Rune of the": Borrowed Flame, War Council, Anvil, '
      + 'Unity. The rule covers every set and every surface that names a rune: the Runeforge, the rune book, tooltips, '
      + 'buff lines, cast lines, card and rune texts, and the guides. Rune ids are unchanged, so saves, replays, '
      + 'snapshots and stats keyed by id keep working; a buff label stored before the change ("Rune of the Anvil") '
      + 'still reads as a rune buff and displays bare. It reverses the morning ruling the same day that the Set 3 '
      + 'Dragon runes take the prefix.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-10-22 (rune naming)', quote: "let's remove 'rune of' for all the runes, so they just show the rune name, like Borrowed Time. etc" },
      { kind: 'code', ref: 'packages/content/src/runes.ts (names + bareRuneLabel); packages/sim/src/state.ts isRuneBuffSource (RUNE_BUFF_LABELS); packages/tools/src/wire-art.ts (legacy RuneOf… art files still match)' },
    ],
    currentBehaviour: 'Conforms as of 2026-10-22: every rune name is bare; the Menagerie keeps one name across its three set twins, which never share a set.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeNamesBare.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  // ── Set 3 Kobold runes (owner 2026-10-22) ──
  {
    id: 'R-KOBOLD-RUNES-1022-01',
    title: 'Refreshing Rubies and Ruby Sales: running meters (4 Refreshes pressed / 3 minions Sold) that each get a random Ruby',
    statement:
      'Refreshing Rubies (Basic, 2) counts every Refresh the player presses, a free one included (the Rosey / Indy meter: '
      + 'the `roll` action only; the fresh Shop of a new turn and rune / hero / spell refreshes never count); every 4th gets a '
      + 'random Ruby. Ruby Sales (Basic, 1) counts every minion you Sell (board or hand, a spell that Sells included); every '
      + '3rd gets a random Ruby. A random Ruby is one of all six types (R-RAND-02). Both meters carry across turns, repeat, '
      + 'print a plain N/M badge, respect the hand cap (they never pay at the acquire moment), and each copy held runs its own meter.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner content ask 2026-10-22 (Set 3 Kobold runes)', quote: 'When you Refresh 4 times, get a Random Ruby. / When you Sell 3 minions, get a Random Ruby.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts advanceRuneThresholds (`refresh` / `sell` meters); reducer `roll`; recruit settleMinionSale' },
    ],
    contentIds: ['rune_refreshing_rubies', 'rune_ruby_sales'],
    currentBehaviour: 'Conforms as of 2026-10-22 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3KoboldRunes1022.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-KOBOLD-RUNES-1022-02',
    title: 'Goleming: Avenge (5), a plain Gemheart Golem summon, then 6 plain Rubies cast on it (combat-only)',
    statement:
      'Goleming (Basic, 2) is a combat Avenge (5) rune (Rune of Fury repeats it; each copy held is its own fire). It summons '
      + 'the printed Gemheart Golem token as a PLAIN summon, not a "when you have space" queue: on a full board the Golem is '
      + 'lost and so are its Rubies. The Golem then casts 6 plain Rubies on itself through the one combat Ruby primitive, so '
      + 'the Ruby strength of the side and every Ruby watcher (Rosey, the Garden, the Gemheart summon trigger) see real '
      + 'casts. A Golem whose landing is deferred (it attacks immediately) gets its Rubies as it lands. The Golem and its '
      + 'Rubies last the fight only (buff permanence by phase).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner content ask 2026-10-22 (Set 3 Kobold runes)', quote: 'Avenge (5): Summon a Gemheart Golem and cast 6 Rubies on it.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runeAvenge(GOLEMING_AVENGE, runeGoleming) + rubiesOnLanding' },
    ],
    contentIds: ['rune_goleming'],
    currentBehaviour: 'Conforms as of 2026-10-22 (new content). The plain-summon (lost on a full board) reading is flagged for owner confirmation.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3KoboldRunes1022.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-KOBOLD-RUNES-1022-03',
    title: 'A "permanent Ruby" cast in combat keeps its stats: they carry back to the Shop board (Red Start)',
    statement:
      'A Ruby the card text calls "permanent" (Red Start, Combatative Rubies, Gemheart, Korn) is cast in combat through '
      + '`playRubyOn(..., permanent)`: the Ruby stats land now and are recorded as a permanent Ruby gain that settle '
      + 'carries back to the run card, like Engraved. Red Start (Epic, 3): at Start of Combat, one permanent Ruby on EACH '
      + 'living friendly Kobold (All-types bodies count), each Kobold its own caster; again per copy held; Twilight repeats it '
      + '(a Start of Combat rune). No Kobold: nothing. Combat-only: the Shop has no Start of Combat replay of it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner content ask 2026-10-22 (Set 3 Kobold runes)', quote: 'Start of Combat: Cast a Permanent Ruby on your Kobolds.' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts playRubyOn (permanent); simulate.ts runRuneStartOfCombat "RED START"' },
    ],
    contentIds: ['rune_red_start', 'rune_combatative_rubies'],
    currentBehaviour: 'Conforms as of 2026-10-22: Red Start reuses the existing permanent-Ruby path (no new primitive).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3KoboldRunes1022.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-KOBOLD-RUNES-1022-04',
    title: "Rosey's Garden: every Ruby cast gives a seeded-random friendly minion +4/+5 permanently, and cannot loop",
    statement:
      "Rosey's Garden (Epic, 3) hears every Ruby CAST at the same chokepoints as Rosey (the Shop's Ruby landing and Shop-offer "
      + 'cast; `playRubyOn` in combat), once PER RUBY (two Rubies cast is two) and per copy held. Each payout gives a '
      + 'seeded-random friendly minion (Shop: the board; combat: the living side) +4/+5. Permanent in both phases: in combat '
      + 'it is recorded as `permaGain` and carried back to the Shop. Bounce hops and the Double Trouble self-Rubies are stats '
      + 'only (never casts), so they pay nothing, and the +4/+5 is a plain buff no Ruby watcher hears: Rosey, the Garden and '
      + 'every Ruby trigger together always settle.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner content ask 2026-10-22 (Set 3 Kobold runes)', quote: 'When you Cast a Ruby, give a random minion +4/+5 permanently.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts roseysGardenHearsRubies; packages/core/src/combat/simulate.ts runeRubyCastCombat (the Garden block)' },
    ],
    contentIds: ['rune_roseys_garden'],
    currentBehaviour: 'Conforms as of 2026-10-22 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3KoboldRunes1022.test.ts'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-RUNE-PREVIEW-1023-01',
    title: 'A rune (or quest) hover previews each card it grants or names ONCE',
    statement:
      'The hover beside a rune lists the cards its reward grants (gilded grants marked) and then its `previewCards`, '
      + 'one card each. A card granted twice by the same reward (a `grant` now plus a `recurringGrant` of it, the Rare '
      + 'Goods shape: Lantern Keeper, Overture) or granted and also named in `previewCards` shows a single preview. '
      + 'A gilded grant of a card is a different-looking card and keeps its own preview. Quest hovers follow the same rule.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-23 (Lantern Keeper hover showed two Lantern of Souls)', quote: 'this doesnt need both previews' },
      { kind: 'code', ref: 'packages/ui/src/RuneCard.tsx previewIdsOf; packages/ui/src/QuestCard.tsx rewardCards' },
    ],
    contentIds: ['rune_lantern_keeper', 'rune_overture'],
    currentBehaviour: 'Conforms as of 2026-10-23: the collector dedupes by id + gilding (was a plain flatMap of every grant).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeCardPreview.test.tsx'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-RUNE-FESTIVAL-1023-02',
    title: 'Traveling Festival adds a flat +2/+2 to every Reveler grant: no growing rune tally, and each Reveler prints the sum',
    statement:
      'Rune of the Traveling Festival does not grow. Its "+2/+2" is added once to what each Reveler pays on Sell (Flame: '
      + 'Attack, Tide: Health, Grove: both), on top of the shared Reveler value; golden doubles the value, never the +2/+2, '
      + 'and a second copy does not raise it (`revelerExtra` takes the max). So the rune shows NO tally (it used to show '
      + 'the value plus 2, which read as the rune growing), and every Reveler text (shop, board, hand, Discover and the '
      + 'combat Unit) prints its live grant WITH the +2/+2 folded in. Festival Luminary is not a Reveler and never gets it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-10-23 (Traveling Festival readout)', quote: "this rune doesn't grow, it just gives +2 to the bonus of the revelers" },
      { kind: 'owner-chat', ref: 'Owner report 2026-10-23 (Reveler text)', quote: 'their value should just gain that one-time +2 to it basically' },
      { kind: 'code', ref: 'packages/ui/src/runeTally.ts (no Festival branch); packages/ui/src/cardText.ts spiritText (revelerExtra); packages/sim/src/recruit.ts revelerSell' },
    ],
    contentIds: ['rune_traveling_festival', 'sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    currentBehaviour: 'Conforms as of 2026-10-23: display only; the engine already paid value + 2 (unchanged).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/spiritText.test.ts', 'packages/ui/src/renderedText.test.tsx', 'packages/sim/src/set3RunesTrancheA.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  // ── Set 3 Dwarf runes + minion changes (owner 2026-10-23) ──
  {
    id: 'R-DWARF-RUNES-1023-01',
    title: 'Last Call: every 3rd minion Sold arms the next Dwarven Ale cast from hand to cast twice (one charge waiting at most)',
    statement:
      'Last Call (Basic, 3; id rune_last_call_set3, the Set 3 twin of the archived Set 2 Avenge rune of the same name) '
      + 'counts every minion you Sell on the `sell` meter (the Ruby Sales meter: every sale path that settles a sale); every '
      + '3rd sale ARMS a charge. The next Dwarven Ale you cast from hand spends it and casts one additional time (twice in '
      + 'all; +1 per copy held), folded into the one cast count so the hand Ale previews x2 while armed. Only a hand cast '
      + 'reads it (an Ale cast by Equipment, a minion or a rune does not spend it), a non-Ale spell never spends it, and '
      + 'the charge waits across turns until an Ale uses it. At most one charge waits: further trips while armed add '
      + 'nothing. The meter repeats, carries across turns and shows the plain N/3 badge.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Set 3 changes 2026-10-23 (new Basic rune)', quote: 'Last Call - 3g - After you Sell 3 minions, your next Dwarven Ale casts twice.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts advanceRuneThresholds (`sell`, armAleRepeat) / spellCastsWithout (lastCallArmed) / runeExtraCasts / spendLastCall; packages/sim/src/reducer.ts hand-cast sites' },
    ],
    contentIds: ['rune_last_call_set3'],
    currentBehaviour: 'Conforms as of 2026-10-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DwarfChanges1023.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-DWARF-RUNES-1023-02',
    title: 'Return Customers: the first 2 Dwarves Sold each turn each return a plain copy to your hand',
    statement:
      'Return Customers (Epic, 3) hears every sale path. The first 2 Dwarves you Sell each turn (All-types bodies count as '
      + 'Dwarves; a non-Dwarf sale neither returns anything nor uses a slot) each return a PLAIN copy to your hand: a fresh, '
      + 'non-gilded body at its printed stats, whatever the sold one had gained or been gilded. One copy per rune copy held. '
      + 'It respects the hand cap: a full hand gets nothing, and that sale still spends one of the two for the turn. The '
      + 'count resets at the turn flip and shows as a plain N/2 badge counting up. Shop only (selling is a Shop action).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Set 3 changes 2026-10-23 (new Epic rune)', quote: 'Return Customers - 3g - The first 2 Dwarves you Sell each turn return a plain copy to your hand' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts runeReturnCustomers (fireOnMinionSold); packages/sim/src/reducer.ts turn-flip reset; packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_return_customers'],
    currentBehaviour: 'Conforms as of 2026-10-23 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DwarfChanges1023.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-SET3-CHANGES-1023-01',
    title: 'Set 3 minion changes 2026-10-23: Mariet gets an Ale, Adeptus T2 +1 Attack, Gravus T6 10/3 Taunt, Shardluck T5 8/4 with 2 and 2, Thymes T5 5/7',
    statement:
      'Mariet: every 4 minions Sold get a random Dwarven Ale (Gilded 2) instead of a Shop spell; the meter is unchanged. '
      + 'Adeptus: Tier 2 (stats 4/1 unchanged); its Echo gives your Shop spells +1 Attack (Gilded +2), through the run spell '
      + 'power channel, from a combat death (carried back) and from a Shop Echo alike. Gravus: Tier 6, 10/3, gains Taunt; '
      + 'its Echo and both tribes are unchanged. Shardluck: Tier 5, 8/4; Choose One casts 2 Rubies on EACH of your Kobolds '
      + '(itself included; owner 2026-10-23) or casts Veinstorm 2 times; Gilded 4 on each and 4 casts. Thymes: Tier 5, 5/7, its '
      + 'Thymepiece unchanged.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner Set 3 changes 2026-10-23 (minion changes)', quote: 'Shardluck -> T5 8/4 Choose One: Cast 2 Rubies on your Kobolds or cast Veinstorm 2 times.' },
      { kind: 'owner-chat', ref: 'Owner 2026-10-23 (Shardluck reading)', quote: 'shardluck should cast 2 rubies on all kobold not 2 random get 1' },
      { kind: 'code', ref: 'packages/content/src/cards/set3/{dwarves,undead,dragons,kobolds}.ts; packages/sim/src/recruit.ts minionSoldGrantSpell (`ale`)' },
    ],
    contentIds: ['dw3_marketing', 'u3_adeptus', 'd3_gravus', 'k3_facetbound', 'dw3_thymes'],
    currentBehaviour: 'Conforms as of 2026-10-23.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3DwarfChanges1023.test.ts', 'packages/sim/src/set3SellDwarves1021.test.ts', 'packages/sim/src/set3Undead.test.ts', 'packages/sim/src/rubyTypes.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-RUNE-COSTS-1023-01',
    title: 'Rune cost pass 2026-10-23: Basic 3-5 cost 1 less and 6+ cost 2 less; Epic 4-7 cost 1 less and 8+ cost 2 less',
    statement:
      'Every rune definition (Basic pool, Epic pool and archived, all sets) was repriced from its printed cost on main: a '
      + 'Basic rune at 3, 4 or 5 Gold costs 1 less and at 6 or more costs 2 less (1 and 2 unchanged; Top Hat, the only Basic at 6, was kept at 6 by owner follow-up); an Epic rune at 4, 5, 6 '
      + 'or 7 Gold costs 1 less and at 8 or more costs 2 less (1 to 3 unchanged). 324 runes changed: Basic 85 (3 to 2), 63 '
      + '(4 to 3), 22 (5 to 4); Epic 63 (4 to 3), 61 (5 to 4), 24 (6 to 5), 4 (7 to 6), 2 (8 to 6); 36 of them '
      + 'archived. Only printed base costs moved: the hero forge discount (clamped at 0), the duplicate sweetener (half the '
      + 'printed cost rounded up) and every other rune price mechanic read the new printed cost unchanged. After the pass no '
      + 'Basic rune but Top Hat (6) costs more than 4 and no Epic rune more than 6.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-10-23 (rune cost pass)', quote: "let's reduce the cost of all 3,4,5 cost basic runes by 1, and reduce the cost of all 4,5,6,7 cost epic runes by 1 across all sets" },
      { kind: 'owner-chat', ref: 'Owner 2026-10-23 (rune cost pass, 8+)', quote: 'if there are any 8+ reduce those by 2' },
      { kind: 'owner-chat', ref: 'Owner 2026-10-23 (rune cost pass, Basic 6+)', quote: 'if there are any basic runes a 6+ gold, reduce their cost by 2' },
      { kind: 'owner-chat', ref: 'Owner 2026-10-23 (Top Hat exception)', quote: 'actually put top hat back to 6 cost' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (each changed `cost:` annotated "owner 2026-10-23"); docs/devlog/2026-10-23-rune-costs.md (full table)' },
    ],
    currentBehaviour: 'Conforms as of 2026-10-23.',
    enforcement: { kind: 'scenario', refs: ['packages/content/src/runeCosts1023.test.ts'], lastVerifiedAt: '2026-10-23' },
  },
  {
    id: 'R-COMPENDIUM-RUNE-REWARDS-SET-01',
    title: "Compendium Rune Rewards list exactly what the shown set's runes can hand you, and search finds them by tribe",
    statement:
      "The Compendium's Rune Rewards section lists every card a rune OFFERED IN THE SHOWN SET grants by name (named "
      + '`grant` cards / Gilded grants, recurring grants, nested multi rewards), using the same set test the Runes tab and '
      + 'the game use (`sets` absent = every set, else it must name the set) and the id the grant delivers in that set. A '
      + "card granted only by another set's rune is never listed (Reconfigurator, from the Set-1-only Rune of "
      + 'Reconfiguration, is not in a Set 2 book). Quest rewards are set-scoped the same way. The search box also matches a '
      + "minion's tribe (id and rail label, either tribe of a dual body), so 'mech' finds Clockwork Assistant and Ancient "
      + 'Wanderer, whose text never says Mech; spells, Gifts and Rubies match on name and text only.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug 2026-10-26 (Compendium, Set 2, Rune Rewards, search "mech")', quote: "searching mech returns this minion, which isnt even possible in set 2 - but the other mechs from rune rewards don't show up. like clockwork assistant and wanderer" },
      { kind: 'code', ref: 'packages/ui/src/compendiumRewards.ts (runeRewardCardsFor / questRewardCardsFor); packages/ui/src/MinionBook.tsx (matchText tribe match)' },
    ],
    contentIds: ['reconfiguredcombinator', 'n2_clockwork', 'n2_wanderer'],
    currentBehaviour: "Conforms as of 2026-10-26 (fix/compendium-rune-rewards-search). Before, the list walked every rune in the registry, so another set's rune rewards leaked into the shown set, and search matched only name and text.",
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/compendiumRuneRewards.test.tsx'], lastVerifiedAt: '2026-10-26' },
  },
  {
    id: 'R-COMPENDIUM-DUOS-TOGGLE-01',
    title: 'The Compendium Duos toggle adds the Duos-only cards and runes to the book, tagged, alongside the regular ones',
    statement:
      'The Compendium has a Duos toggle right after Gilded, off by default. Off, the book lists only what a regular run '
      + "can find: no Duos-only card, Whisper or rune (and so no Duos rune reward). On, the shown set's Duos pool "
      + '(`duosPoolFor`, the same by-tribe rule a Duos run draws from: a Duos card joins a set by its tribe, neutrals, '
      + 'All-type and spells join every set) is listed IN ADDITION to the regular cards and narrowed by the same set, '
      + "tribe, tier and search filters; the Duos Whispers (CueBee's Pass) join Gifts; the Duos-only runes join the Runes "
      + 'tab and their named cards (the Megamimic) join Rune Rewards. Every Duos-only card or rune wears a small Duos tag. '
      + 'Gilded and Duos combine (the Duos cards show their Gilded form). The toggle is not remembered, the same as Gilded.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-30 (Compendium)', quote: 'add a duos flag next to gilded in compendium to view duos cards in addition to regular' },
      { kind: 'code', ref: 'packages/ui/src/MinionBook.tsx (duos state, poolIds(setId, duos), isDuosOnly, DuosTag); packages/ui/src/compendiumRewards.ts (runeRewardCardsFor duos)' },
    ],
    contentIds: ['duo_monstrocity', 'duo_w_pass', 'duo_megamimic', 'rune_megamimed'],
    currentBehaviour: 'Conforms as of 2026-10-30 (feat/compendium-duos-toggle). Before, Duos cards never showed in the book and the Duos-only runes leaked into every Runes tab.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/compendiumDuos.test.tsx'], lastVerifiedAt: '2026-10-30' },
  },
  {
    id: 'R-RAIL-SCOUT-RUNE-TIP-02',
    title: "Hovering a rune on a lobby rail seat's card opens that rune's tip, with that seat's live values",
    statement:
      "Every seat's scout card on the lobby rail (hovered or pinned, in every mode that draws the rail: lobby, Practice, "
      + 'Ranked Duos, Versus 1v1 / group / Duos, and spectating) can be reached with the pointer: it stays up while the '
      + 'pointer crosses from the seat to it, and while the pointer is on it. Hovering (or tapping, on touch) a filled rune '
      + "socket opens the same rune tip the player's own rack shows (name, text with the current value in place, the live "
      + "reward line, the state pill with the meter), mounted only while hovered and kept on screen. The values are that "
      + "seat's: your own seat (or the watched player's) reads the whole run, so every value and meter is live; any other "
      + "seat reads its captured board, so its grown combat values (Wild Hunt, Packcraft, Beastial Swarm, Borrowed Flame) "
      + "and Rune of Recollection's first spell are live, while Shop-only meters print their base and no count. "
      + 'Extends R-RAIL-SCOUT-RUNE-TIP-01 (PR #2513, the pinned card only) to the hover card, every seat kind and live values.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: "Kevin via the coordinator, 2026-11-01, with a screenshot of a Docked rail seat's hover card", quote: 'mouseover on runes here is important, and it should show any relevant values' },
      { kind: 'fix-pr', ref: 'PR feat/rail-scout-rune-hover (2026-11-01): the shared RuneTipBody; the scout card takes the pointer with a close grace; sockets mount the tip on hover' },
      { kind: 'code', ref: 'packages/ui/src/runeTipBody.tsx; packages/ui/src/LobbyPanel.tsx ScoutRuneSocket / leaveScout; packages/sim/src/lobby/runLobby.ts boardIntel (firstSpellId)' },
    ],
    contentIds: ['rune_wild_hunt', 'rune_recollection'],
    currentBehaviour: "Conforms as of 2026-11-01. Before, the hover card closed the moment the pointer left the seat, and on the Docked rail the socket tip never became visible even on a pinned card; the tips printed no meter for your own seat and no Recollection spell. Since 2026-11-02 (R-RAIL-SCOUT-DELAY-01) the crossing is a measured strip between the card and its seat rather than a 160 ms close grace.",
    example: 'Your seat holds Wild Hunt grown by 10 and Overtime at 5 of 12 Gold: hovering the Wild Hunt socket reads +12 Attack, the Overtime socket shows 5/12g, exactly as your rack does.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/lobbyScoutRuneTip.test.tsx'], lastVerifiedAt: '2026-11-01' },
  },
  {
    id: 'R-RUNE-ARRIVAL-ONCE-01',
    title: "A bought rune's arrival plays once, never again on a swap, remount or another run's screen",
    statement:
      "When the Runeforge ceremony hands its rune over, the badge's arrival (the implosion, its sound and the art pop) "
      + 'plays exactly once for that purchase. It never plays again when the badge row remounts: swapping to your Duos '
      + "teammate's view and back, any number of times, a replay seek, or any other rebuild of the status bar. It never "
      + "plays on another run's badges either (your teammate owning the same rune at the same slot). A NEW purchase "
      + 'still plays its own arrival. Presentation only: the rune reward is granted once, by the buy, and nothing on a '
      + 'view swap re-runs it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-11-02 (live, Versus Duos)', quote: 'going back and forth sometimes causes runes to "trigger" as if they were just equipped' },
      { kind: 'fix-pr', ref: 'PR fix/rune-arrival-replay (2026-11-02): the played-arrival memory moved from a component ref to module state keyed by run + seq; the cue carries its run' },
      { kind: 'code', ref: 'packages/ui/src/useRuneArrivalFx.ts (playedArrivals, the returned cue); packages/ui/src/QuestBadges.tsx; packages/ui/src/Recruit.tsx cueRuneArrival' },
    ],
    contentIds: ['rune_ninefold_commerce'],
    currentBehaviour: "Conforms as of 2026-11-02. Before, the store kept the last cue after it played and the badge row's \"already played\" memory died with each mount, so every teammate-view swap (the StatusBar is keyed on the run) replayed the last bought rune's arrival. The picture is R-FX-RUNE-LOOKS-01's from 2026-12-28.",
    example: 'Buy Ninefold Commerce, watch it arrive, then swap to your teammate and back five times: the arrival played once.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeArrivalReplay.test.tsx'], lastVerifiedAt: '2026-11-02' },
  },
  {
    id: 'R-ECHOES-CHARGE-01',
    title: 'A "when you have space" rune spends a charge only on a slot that is really free',
    statement:
      'A rune that fills free board slots a limited number of times per combat (Living Echoes, the Brood, Decoy Sigil) '
      + 'spends one charge per body that actually takes a slot. A body already summoned but still waiting to land (an '
      + '"attacks immediately" summon) counts as holding its slot, so the remaining charges wait and fire the next time '
      + 'space opens, until all of them are used.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-11-03, with a screenshot of the Living Echoes tooltip', quote: 'if the first sunmane survives, no other sunmanes summon once space clears up again' },
      { kind: 'fix-pr', ref: 'PR fix/living-echoes-charges (2026-11-03): fillFreeSlots counts queued deferred summons via slotsTaken' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts slotsTaken / fillFreeSlots' },
    ],
    contentIds: ['rune_living_echoes', 'rune_brood'],
    currentBehaviour: "Conforms as of 2026-11-03. Before, the fill counted only living bodies, so a queued Sunmane did not hold its slot: one free slot spent all 3 charges at once and the extra Sunmanes found no room and were lost.",
    example: 'Six minions plus Living Echoes: one Sunmane arrives at once. Each later death opens a slot and the next Sunmane arrives, three in total.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeBatch10.test.ts'], lastVerifiedAt: '2026-11-03' },
  },
  {
    id: 'R-EMPTY-PLATE-CONSUME-01',
    title: 'Rune of the Empty Plate counts every Consume',
    statement:
      'Every minion Consumed ticks the Empty Plate once: a Fodder eaten, a Shop minion eaten by a Demon, the Starform '
      + 'eating a Shop minion, a Demon eating the Starform, and a Celestial consuming the Starform on the buy. A Gilded '
      + 'double-stat eat is still one minion. A Starform buy with no receiver consumes into nothing and does not count. '
      + 'Progress is banked across turns.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-11-08', quote: '"consume" is consuming fodder/starform consumption/regular shop consumes' },
      { kind: 'fix-pr', ref: 'PR fix/empty-plate-any-consume (2026-11-08): the consume meter also ticks in consumeShopOffer, consumeStarform and Fodder Treatment' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts noteFodderConsumed / consumeShopOffer / spellSellToDemon; packages/sim/src/starform.ts consumeStarform' },
    ],
    contentIds: ['rune_empty_plate'],
    currentBehaviour: 'Conforms as of 2026-11-08. Before, only Fodder ticked the meter, so in Set 2 (every Demon eats Shop minions) the rune never paid.',
    example: 'A Demon that eats the right-most Shop minion at End of Turn: one this turn, one next turn, and the second hands you a Shop spell.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/emptyPlateConsume.test.ts'], lastVerifiedAt: '2026-11-08' },
  },
  {
    id: 'R-SET2-RUNES-BN-01',
    title: 'Piggy Bank: all unspent Gold carries over, uncapped; its End of Turn is the repeat form',
    statement:
      'Piggy Bank (Basic, 2, Set 2) banks every Gold left when the Shop turn ends into next turn\'s opening (no cap, owner ruling), '
      + 'after the End of Turn effects run. Its End of Turn half is the REPEAT form (R-REPEAT-01): +1/+3 on a random friendly '
      + 'minion, once as the base and once more per unspent Gold, each tick its own beat and a fresh seeded pick. A second copy '
      + 'runs the End of Turn half again; the carry itself happens once.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 2 rune batch review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md)', quote: 'Piggy Bank: all unspent Gold carries over, with no cap.' },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicNeutral.ts piggyBankCarry / piggyBankTick; recruit.ts runRecurringEndOfTurn (runePiggyBank) + recurringTickCount; reducer.ts endRecruitTurn' },
    ],
    contentIds: ['rune_piggy_bank'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNES-BN-02',
    title: 'Hazard Pay and Late Bloomer: Shop economy runes, paid per copy',
    statement:
      'Hazard Pay (Basic, 0) pays after a LOST combat (not a draw), as the next Shop opens, on its own Start of Turn beat: '
      + '4 Gold and 2 banked free Refreshes per copy held (owner balance 2026-11-15; was 3 Gold and 1), plus 5 Armor when '
      + 'taken (R-RUNE-PICK-ARMOR-01). Late Bloomer (Basic, 2) pays on every Shop Tier step, a free one '
      + 'included (Summit Passage, a Citadel commission): 2 Gold and +3/+3 to every board minion (permanent), per copy held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 2 rune batch review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md)', quote: 'After you lose a combat, gain 3 Gold and a free Refresh. / When you upgrade your Shop, gain 2 Gold and give your minions +3/+3.' },
      { kind: 'owner-chat', ref: 'owner rune balance pass 2026-11-15', quote: 'Gain 5 Armor, and after you lose a combat gain 4 Gold and 2 free Refreshes' },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicNeutral.ts hazardPayTurnStart / lateBloomerOnUpgrade; reducer.ts advanceCombat, upgrade, upgradeShopTier, payCommissionOnce' },
    ],
    contentIds: ['rune_hazard_pay', 'rune_late_bloomer'],
    currentBehaviour: 'Conforms as of 2026-11-15 (Hazard Pay balance pass).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-SET2-RUNES-BN-03',
    title: 'Second Opinion: every Discover offers one more option; its own Discover opens once, at the Shop Tier',
    statement:
      'Second Opinion (Basic, 3) raises every Discover\'s option count by 1 per copy held (`discoverOptionCount`: minion, spell, '
      + 'Gift / pool, and the hero-power Discovers). Its own Discover opens ONCE when the rune is taken, a minion of exactly the '
      + 'Shop Tier, and already offers the extra option (owner ruling 2026-11-12).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 2 rune batch review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md)', quote: 'Your Discovers offer 1 more option. Discover a minion.' },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicNeutral.ts discoverOptionCount; recruit.ts openDiscover / offerSpellDiscover / offerDiscover' },
    ],
    contentIds: ['rune_second_opinion'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNES-BN-04',
    title: 'Shield Wall, Shatterproof, Warm-Up: combat runes, symmetric on both sides',
    statement:
      'Shield Wall (Basic, 2) is a Start of Combat rune (Twilight repeats it, Combat Prowess replays it in the Shop): every '
      + 'living friendly Taunt minion +4/+6 for the fight. Shatterproof (Basic, 2) pays EVERY friendly Ward loss (no cap, owner '
      + 'ruling): that minion +5/+5 permanently, so a Ward that re-forms and breaks again pays again. Warm-Up (Basic, 2) is a '
      + 'side-wide Pummel (180) over every friendly minion\'s landed damage, a lifetime tally carried across fights (Heavy Hand '
      + 'doubles it); each crossing banks 2 Gold next turn per copy held, at most twice per fight (one hit crossing two '
      + 'multiples pays both), later crossings that fight are spent (owner 2026-11-21: was Pummel (150), once per combat). '
      + 'All three run off the side\'s own mods, so a served opponent holding them gets the same behaviour.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 2 rune batch review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md)', quote: 'Shatterproof: every Ward loss gives +5/+5 permanently. No per-combat limit. Intended.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat (Shield Wall), registerShatterproof, noteWarmUp' },
      { kind: 'owner-chat', ref: 'Kevin, 2026-11-21', quote: 'make the pummel rune twice per combat max instead of once, but make it pummel (180)' },
    ],
    contentIds: ['rune_shield_wall', 'rune_shatterproof', 'rune_warm_up'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content). Warm-Up re-tuned 2026-11-21 to Pummel (180), twice per combat.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-21' },
  },
  {
    id: 'R-SET2-RUNES-BN-05',
    title: 'Golden Handshake and Loyal Customer',
    statement:
      'Golden Handshake (Basic, 1) hears every Gild through the one chokepoint (`noteGilded`: a triple, a Gild effect, a '
      + 'Gilded grant or Discover pick): your board +2/+2, permanent in the Shop. In combat a Gild (Auric Runemaster, the '
      + 'Ancient of Time) gives that side\'s living minions +2/+2 for the fight. Loyal Customer (Basic, 3) counts minions bought '
      + '(the Starform included; a displaced re-buy is not counted); every 4th costs 0, shown on the coin. A buy already free '
      + 'for another reason still counts and leaves the free one unused. A duplicate pays the sweetener.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Set 2 rune batch review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md)', quote: 'When you Gild a minion, give your minions +2/+2. / Every 4th minion you buy is free.' },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicNeutral.ts goldenHandshakeOnGild / loyalCustomerArmed / noteLoyalCustomerBuy; reducer.ts offerBuyPrice; simulate.ts goldenHandshakeCombat' },
    ],
    contentIds: ['rune_golden_handshake', 'rune_loyal_customer'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-01',
    title: 'Deep Pockets is a per-turn window that pays once a turn',
    statement:
      'A threshold rune that counts "each turn" or "in a turn" (Deep Pockets: the first 8 Gold spent each turn gets a random '
      + 'Dwarf) starts every turn at 0, pays at most '
      + 'once that turn, and carries no remainder across the rollover. Its badge reads x/N and stays full once it has paid.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner review 2026-11-12 (docs/design/2026-11-12-set2-rune-batch.md, Basic tribal)', quote: 'The first time you spend 8 Gold each turn, get a random Dwarf.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts the turn setup re-arm (resetEachTurn); packages/sim/src/recruit.ts advanceRuneThresholds' },
    ],
    contentIds: ['rune_deep_pockets'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes; Rowdy Crowd left this rule 2026-11-22, see R-SET2-TRIBAL-RUNES-06). The `resetEachTurn` field existed on the threshold engine but was never read until now.',
    example: 'Spend 5 Gold this turn and 3 next turn: no Dwarf. Spend 16 Gold in one turn: one Dwarf.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-06',
    title: 'Rowdy Crowd pays every 4 cards played, counting across turns',
    statement:
      'Rowdy Crowd counts every card you play on one running meter that never resets at the turn rollover. Each time it '
      + 'reaches 4 it gives your board Dwarves +2/+3 permanently and starts again, so it can pay more than once a turn. Its '
      + 'badge reads x/4 as the countdown.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-22', quote: 'change this to "when you play 4 cards, give your dwarves +2/+3" ... every 4 cards is what i meant' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_rowdy_crowd; packages/sim/src/recruit.ts advanceRuneThresholds' },
    ],
    contentIds: ['rune_rowdy_crowd'],
    currentBehaviour: 'Conforms as of 2026-11-22.',
    example: 'Play 3 cards this turn and 1 next turn: Dwarves +2/+3. Play 8 cards in one turn: Dwarves +4/+6.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts'], lastVerifiedAt: '2026-11-22' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-02',
    title: 'Bloodscent and Trophy Hunter hear a Beast that kills by attacking',
    statement:
      '"When a Beast kills a minion" is a Slaughter: a friendly Beast attacks and its strike (or cleave) kills an enemy minion, '
      + 'on either side. Bloodscent gives that Beast +4/+4 permanently per copy (kept after combat). Trophy Hunter banks 1 Gold '
      + 'for next turn per copy, for the first 3 kills each combat.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner review 2026-11-12 (Set 2 rune batch)', quote: 'When a Beast kills a minion, gain 1 Gold next turn. (3 per combat.)' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts set2TribalOnKill (the Slaughter block, the Rune of the Trophy reading)' },
    ],
    contentIds: ['rune_bloodscent', 'rune_trophy_hunter'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes). A defending Beast that kills its attacker by retaliation does not count, as for every Slaughter.',
    example: 'A Beast that kills five 1-Health minions: Trophy Hunter banks 3 Gold, Bloodscent gives it +20/+20 to keep.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-03',
    title: 'Last Howl and Ruby Dust hear a friendly death after its Echo',
    statement:
      'Last Howl resummons the first friendly Beast with an Echo to die each combat, once, as its base card (a Gilded one at '
      + 'its doubled base) with its Echo intact, after its own Echo has fired and taken the room it needs. Ruby Dust: a friendly '
      + 'minion carrying Rubies (Shop Rubies or this fight\'s) dies, and a permanent Ruby is cast on a random living friendly '
      + 'Kobold, per copy.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner review 2026-11-12 plus the brief\'s ruling on the doc\'s open point 5', quote: 'Last Howl resummons once with base card stats and its Echo intact' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts the avenge broadcast handler under SET 2 RUNES, BASIC TRIBAL' },
    ],
    contentIds: ['rune_last_howl', 'rune_ruby_dust'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes).',
    example: 'Two T-Rexes die: the first comes back once at its base stats and can Echo again; the second stays dead.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-04',
    title: 'Pitchforks and Imp Legion hit enemies, so they act in combat only',
    statement:
      'Pitchforks: every friendly Imp summoned (a token, a Rise return, a resummon) deals 3 damage to 2 different random '
      + 'enemies, per copy, the Imp as the source. Imp Legion: every friendly Imp (board, hand and combat summons) carries '
      + '"Echo: deal 3 damage to the lowest-Health enemy" (ties: the left-most; one hit per copy; a Gilded Imp is not '
      + 'doubled). The Shop has no enemies, so both are inert there by membership. DEMON DAMAGE (owner 2026-11-13): the Imp '
      + 'deals both (the dying Imp deals the Imp Legion Echo), each counted like a Fel Spikes spray: one friendly-Demon-damage '
      + 'reaction per LANDED hit (Rad Rachel, Impossible Todd, Ruinous Lord, Rune of Ruins), the Imp\'s Pummel and Execute, '
      + 'and its kill is a minion kill for Wildfire. One Pitchforks throw lands both hits, then the reactions, then the deaths.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner review 2026-11-12 (Pitchforks cost 4 at 3 damage to 2 enemies)', quote: 'Imps deal 3 damage to 2 enemies when summoned.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts pitchforksOnSummon + sourcedVolley; packages/core/src/effects/arena.ts deathrattleDamageLowestEnemy (combat factory passes the dying Imp as source)' },
      { kind: 'owner-chat', ref: 'owner ruling 2026-11-13 (via coordinator)', quote: 'What about pitchforks and imp legion? Those should also count as demon damage' },
    ],
    contentIds: ['rune_pitchforks', 'rune_imp_legion'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes). The doc assumed Pitchforks also fires in the Shop; the arena rule that the Shop has no enemies makes it a no-op there.',
    example: 'An Imp summoned by an Echo picks two different enemies and deals 3 to each.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts', 'packages/sim/src/set2RunesCombined.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-TRIBAL-RUNES-05',
    title: 'The Shop-side tribal runes: Collections, Flamekeeper, Hatchling Roost, Dragon Hoard, Rough Cut',
    statement:
      'Collections: selling a Demon raises the permanent Shop buff +3/+2 (owner balance 2026-11-15; was +2/+2). Flamekeeper: every Dragonflame cast (Shop or combat, '
      + 'any caster) gives your board Dragons +2/+2 permanently. Hatchling Roost: a Dragon with a Shout costs 1 Gold in the '
      + 'Shop, any Tier, other discounts on top. Dragon Hoard (owner rework 2026-11-13): every 3 Gold spent gets a '
      + 'Dragonflame, REPEATING (10 Gold = 3), on the shared `gold` threshold meter, the remainder carried across turns, '
      + 'and Big Spender doubles what it hears like every spend-Gold trigger; the badge prints x/3. Rough Cut: a Ruby cast on a Kobold (both phases) also casts '
      + 'one on a random friendly non-Kobold, which never chains.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner review 2026-11-12 plus the brief\'s rulings on open points 6 and 7', quote: "Rough Cut's extra Ruby goes to a random friendly non-Kobold and does not chain" },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicTribal.ts; packages/core/src/effects/factories.ts playRubyOn (Rough Cut)' },
    ],
    contentIds: ['rune_collections', 'rune_flamekeeper', 'rune_hatchling_roost', 'rune_dragon_hoard', 'rune_rough_cut', 'rune_guels_apprentice'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes).',
    example: 'Cast a Ruby on a Kobold beside a Dwarf: the Dwarf gets a Ruby too. Cast one on the Dwarf: nothing extra.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesBasicTribal.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  // ── Set 2 rune batch, Epic neutral (owner 2026-11-12) ──
  {
    id: 'R-SET2RUNE-EN-01',
    title: 'Top Shelf, Wholesale and Grudge: the Shop-side Epic neutral runes',
    statement:
      'Top Shelf: after every Refresh you press, one minion offer is from the Tier above your Shop (per copy held). The Shop '
      + 'never grows: a short row fills a free slot, a full row replaces the right-most minion offer that is not already '
      + 'above your Tier. At the top Tier (owner 2026-11-23, was nothing) it guarantees that Tier instead: the two right-most minion offers are minions of your Shop Tier, two more per copy held. Wholesale: every Shop minion offer costs 1 less per copy held, '
      + 'floored at 0; spells and Rubies are untouched. Grudge: after a lost combat (a draw is not a loss) the next Shop '
      + 'opens a minion Discover from your Shop Tier + 1, capped at Tier 7, on its own Start of Turn beat, one per copy held. '
      + 'Grudge costs 0 and gives 10 Armor when taken (owner balance 2026-11-15, R-RUNE-PICK-ARMOR-01).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (Epic, neutral); owner rulings 2026-11-12', quote: 'Top Shelf does nothing extra at the top Tier' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts offerTopShelf (roll branch) / offerBuyPrice wholesaleOff / advanceCombat Grudge recordSotBeat' },
    ],
    contentIds: ['rune_top_shelf', 'rune_wholesale', 'rune_grudge'],
    currentBehaviour: 'Conforms as of 2026-11-23 (top-Tier guarantee). Before 2026-11-23, Top Shelf did nothing at the top Tier.',
    example: 'Tier 3 Shop with Top Shelf: every Refresh shows one Tier 4 minion. Lose a fight at Tier 6 with Grudge: the next Shop opens a Tier 7 Discover.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesEpicNeutral.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2RUNE-EN-02',
    title: 'Double Bill and Bulwark Line: Start of Combat runes, with Shop replays',
    statement:
      'Double Bill (renamed from "Opening Act", which belongs to the hero quests of Fi): at Start of Combat the left-most and '
      + 'right-most minions with a Shout fire it through the shared Shout path (a counted shout, Drakko folded); one Shout '
      + 'minion fires once; per copy held. Bulwark Line: at Start of Combat every Taunt minion gains a normal Ward. Both '
      + 'texts begin "Start of Combat:", so Twilight repeats them, and both have a Combat Prowess Shop replay (R-RUNE-14). '
      + 'A second Bulwark Line pays the duplicate sweetener (a Ward cannot stack).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (Epic, neutral); owner rename 2026-11-12', quote: 'Opening Act (Epic) is renamed "Double Bill"' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat (runeBulwarkLine / runeDoubleBill); packages/sim/src/recruit.ts socRuneReplaysOf' },
    ],
    contentIds: ['rune_double_bill', 'rune_bulwark_line'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes).',
    example: 'Three Shout minions: the first and the last Shout at the bell, the middle one does not.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesEpicNeutral.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2RUNE-EN-03',
    title: 'Bastion re-forms a normal Ward that every Ward-loss trigger hears again; Mirror Sheen fires on every Ward loss',
    statement:
      'Bastion: the first friendly minion to lose Ward each combat (side-wide, one per copy held) gets the Ward back at '
      + 'once, as a normal Ward. When that Ward is lost again, every Ward-loss trigger (Mirror Sheen, Shatterproof) fires '
      + 'again. Mirror Sheen: whenever a friendly minion loses Ward, it deals damage equal to its Attack to a random enemy '
      + '(the minion is the damage source; 0 Attack deals nothing; one hit per copy held). Both work identically for an '
      + 'opponent snapshot holding the rune.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-11-12 (Set 2 rune batch brief)', quote: 'the regained Ward DOES retrigger Shatterproof and Mirror Sheen when it is lost again' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts registerWardRunes (onLoseDivineShield, BASTION_KEY)' },
    ],
    contentIds: ['rune_bastion', 'rune_mirror_sheen'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new runes).',
    example: 'A Warded 7-Attack minion with both runes: its Ward breaks (7 damage to a random enemy), comes back, breaks again (7 more).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesEpicNeutral.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-01',
    title: 'Big Spender and Royal Treasury: the Dwarf economy Epics (Shop only)',
    statement: 'Big Spender (Epic Dwarf, 4): each Gold you spend counts TWICE (three times with two copies) for every mechanic that counts Gold spent; see R-BIG-SPENDER-ALL-01 (owner 2026-11-17, which superseded the 2026-11-12 split that kept the tally readers, Indy\'s recharge and the quest objective on real Gold). Royal Treasury (Epic Dwarf, 4): every Dwarf minion bought (All-types included) ticks a run-long meter; each 5th raises max Gold by 1 per copy held, above the cap, and it repeats. Its badge prints the meter and the max Gold given so far.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (owner review of 78 concepts, 2026-11-12)', quote: 'Royal Treasury repeats every 5 Dwarves bought (owner ruling 2026-11-12)' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts spendGold (the Big Spender rebind) and the buy block (Royal Treasury); packages/ui/src/runeTally.ts' },
    ],
    contentIds: ['rune_big_spender', 'rune_royal_treasury'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-02',
    title: 'Feral Return: a Start of Combat Rise on the left-most Beast, and +5/+5 for every Beast that Rises',
    statement: 'Feral Return (Epic Beast, 4). Start of Combat: the left-most living Beast that does not already hold Rise gains Rise (one per copy; Twilight repeats it and reaches the next Beast). Any friendly Beast that Rises, whatever gave it Rise, gains +5/+5 per copy right after its return: for that fight in combat, permanently in the Shop (a Shop buff is).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (owner review of 78 concepts, 2026-11-12)', quote: 'Beasts that Rise gain +5/+5.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat + runeRiseRunes; packages/sim/src/recruit.ts runeRiseRunesShop' },
    ],
    contentIds: ['rune_feral_return'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-03',
    title: 'Pack Tactics and Blood Frenzy: Beast Rallies fired without the Beast swinging',
    statement: 'Pack Tactics (Epic Beast, 4): a friendly Beast that can Rally and is chosen as an attack\'s target fires its Rally as the swing winds up, before the hit (a free Rally: every Rally multiplier, the Rally watchers and the tallies), once per copy. A Cleave or splash neighbour is not attacked. Blood Frenzy (Epic Beast, 4): every enemy minion a friendly Beast kills by attacking (the Slaughter kill) fires the left-most living Rally once per copy, the same free Rally. Both are combat only.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (owner review of 78 concepts, 2026-11-12)', quote: 'Your Beasts\' Rallies also trigger when that Beast is attacked. / When a Beast kills a minion, trigger your left-most Rally.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts performAttack (the wind-up, the on-kill block), fireFreeRally' },
    ],
    contentIds: ['rune_pack_tactics', 'rune_blood_frenzy'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-04',
    title: 'Hellfire is Demon damage dealt by the Demon; Wildfire turns a friendly minion\'s kill into one sourceless hit',
    statement: 'Hellfire (Epic Demon, 3): a friendly Demon\'s swing (as it winds up) and a friendly Demon\'s death (a Rise death included) each deal 1 damage to every enemy minion, once per copy, DEALT BY THAT DEMON (the dying Demon for the death half). It is Demon damage, counted exactly like one Fel Spikes spray: every hit lands, then one friendly-Demon-damage reaction per LANDED hit (Rad Rachel, Impossible Todd, Ruinous Lord, Rune of Ruins) in hit order, then the deaths, the Demon credited as killer. Each landed hit advances that Demon\'s Pummel, and an Execute Demon executes what it lands on (its venom spends on the first landed hit). Wildfire (Epic Demon, 4): when an enemy minion dies and the hit that felled it was dealt by a minion on the rune\'s side (an attack, a retaliation, Cleave, a sourced Echo / Rally / Bleed, Pitchforks, Imp Legion\'s Echo, a Hellfire volley; the dealer may itself be dead), deal the dead enemy\'s Attack as it died to ONE random living enemy minion (seeded). 3 times per combat per copy. Wildfire\'s own hit has no minion source, so it never chains, and it is not Demon damage. A sourceless kill (a rune volley without a dealer, a spell), a destroy, a 0-Attack death or an empty enemy board spends no use.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (owner review of 78 concepts, 2026-11-12)', quote: 'When a Demon attacks or dies, deal 1 damage to all enemies.' },
      { kind: 'owner-chat', ref: 'owner rulings 2026-11-13 (via coordinator)', quote: 'Hellfire only counts as Demon damage. / Make sure to note in hellfire that it counts as demon damage. / Change it so it cannot chain and only triggers when a minion kills an enemy' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts hellfireVolley / runeHellfire / runeFireOnDeath; lethalSource in applyDamage' },
    ],
    contentIds: ['rune_hellfire', 'rune_wildfire', 'rune_ruins', 'dm_radrachel', 'dm_todd', 'dm_ruinouslord'],
    currentBehaviour: 'Conforms as of 2026-11-13 (reworked the same day).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-05',
    title: 'Elder\'s Voice: End of Turn repeats the first Shout played this turn twice, body or no body',
    statement: 'Elder\'s Voice (Epic Dragon, 3; owner rework 2026-11-21, was a Start-of-Combat refire). The Shop records the first Shout CARD played from hand each turn (playCard: card id, gild, a snapshot of the body; triggered Shouts never record) and clears it at the next turn start. At End of Turn, per copy held, that Shout fires twice through the shared Shop Shout path (replayBattlecry), each repeat its own End-of-Turn tick and beat under the rune. The source is the body if it is still on the board; otherwise a stand-in rebuilt from the snapshot, so a part aimed at the minion itself (a self-buff, an adjacency) does nothing while the rest resolves, and a targeted Shout picks a random legal target. Multipliers apply at one boundary each: Drakko and the Choir family inside the Shout fold, Chronos / Chrono Staff / Parliament as End-of-Turn repeats (1 rune + Drakko + Chronos = 2 x 2 x 2 = 8 fires). A repeat cannot re-enter Elder\'s Voice. No Shout played: nothing, no beat. Shop-only: nothing at Start of Combat.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'owner ask 2026-11-21 (via coordinator)', quote: "change it so it says 'End of Turn: repeat the first shout played this turn twice.' ... the card shouldnt need to be on board to repeat it" },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts noteEldersVoicePlay / fireEldersVoice / recurringEotEffects (runeEldersVoice)' },
    ],
    contentIds: ['rune_elders_voice'],
    currentBehaviour: 'Conforms as of 2026-11-21 (reworked).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-21' },
  },
  {
    id: 'R-SET2-EPIC-TRIBAL-1112-06',
    title: 'Vein Finder and Gem Rain: Ruby showers (with Engraving Gems)',
    statement: 'Vein Finder (Epic Kobold, 3): every 3rd Refresh the player presses (the refresh meter, free ones included) casts a Ruby on every board minion (the Mountain Trade shower); the badge counts N/3. Gem Rain (Epic Kobold, 4): Start of Combat, 2 PERMANENT Rubies on every living friendly minion, each its own caster, once per copy (Twilight repeats it). Beside Engraving Gems the Gem Rain Rubies are already permanent: they carry back once and Engraving does not claim them.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'docs/design/2026-11-12-set2-rune-batch.md (owner review of 78 concepts, 2026-11-12)', quote: 'After every 3rd Refresh, cast a Ruby on all your minions. / Start of Combat: cast 2 permanent Rubies on all your minions.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts runRuneStartOfCombat (Gem Rain); packages/sim/src/recruit.ts advanceRuneThresholds (rubyAll)' },
    ],
    contentIds: ['rune_vein_finder', 'rune_gem_rain', 'rune_engraving_gems'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicTribalRunes1112.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-IGGY-01',
    title: 'Iggy Iggy: one Immune Iggy with Ward, on pickup',
    statement: 'Iggy Iggy (Epic Dragon, 3, Set 2) grants ONE Immune Iggy (the Set 3 Dragon d3_iggy; the card index is global, so a Set 2 rune may hand it out) the moment the rune is taken, with Ward stamped on that granted copy only (never the shared card). It never grants again. A full hand follows every grant rune: the rune turn allows 20 cards in hand, then the board, then the hand over-caps (a rune reward is never lost).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner addition 2026-11-13 (Set 2 rune batch)', quote: 'Get an Immune Iggy with Ward.' },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_iggy_iggy (grant + grantKeywords, the Badger shape); packages/sim/src/reducer.ts applyQuestReward grant' },
    ],
    contentIds: ['rune_iggy_iggy', 'd3_iggy'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesCombined.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-SHOPMADNESS-01',
    title: 'Shop Madness: Shop minions +3/+3 (ongoing), and the Shop always holds 6 minions',
    statement: 'Shop Madness (Basic, 1, Set 2, Shop-only). On pickup it adds +3/+3 to the permanent run-wide Shop buff, so every minion in the Shop now AND every minion that enters it for the rest of the run shows and buys with +3/+3 (per copy taken). While held, the Shop row holds 6 MINIONS at every Shop Tier (a Refresh, the turn roll, a frozen top-up), and the moment a minion leaves it for any reason (bought, consumed, stolen, Discovered, passed, archived, a Starform cashed in) a fresh minion from the seeded pool takes its slot. Consumes and steals refill mid-action, so an effect that eats repeatedly (Hydraskus: every Demon eats) always finds a target; every other path refills at the action boundary. Row spells, Rubies, the spell slot and the Starform are not minions and are not counted. A refill never removes anything, so it cannot trigger another refill; a dry pool simply leaves the row short. Opponent snapshots are unaffected.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner addition + rulings 2026-11-13 (Set 2 rune batch)', quote: 'There are always 6 minions in the shop. ... hydraskus will trigger the consumes fully' },
      { kind: 'code', ref: 'packages/sim/src/shop.ts refillShopMadness / rollShopRow / topUpTavern; packages/sim/src/recruit.ts consumeShopOffer + the steal chokepoint; packages/sim/src/reducer.ts settleAction + applyQuestReward combatFlag' },
    ],
    contentIds: ['rune_shop_madness', 'dm_hydraskus'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2ShopMadness.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SHOPMADNESS-REALTIME-01',
    title: 'Shop Madness refills show in real time: each eat, its stat climb and its refill play one after another',
    statement: 'With Shop Madness, every removal from the Shop is shown as it happens. At End of Turn (Hydraskus: every Demon eats) each bite is its own full beat, never sped up as a repeat chain: the meal streams from the slot it sat in into its eater (R-FX-CONSUME-SHARDS-01), the stats of that eater climb on that beat, and the fresh minion (with the +3/+3) then appears in that same slot, before the next Demon bites. The slot stays held while its refill is on the way, so the row never closes and reopens, and the next Demon always eats a minion that is on screen. The End-of-Turn batch carries this as `fodderEaten` (with `offerUid`) and `shopChanged: refilled` (with `replaces`, on the `consume.refill` marker); the projection shows each refill in the slot of the minion it replaced. Mid-Shop eats (a Shout) hold the eaten slot until the meal has gone, then the refill appears there; a bought minion is replaced in its slot in the same commit. Presentation only: the resolved state is identical.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-13 (Shop Madness x Hydraskus screenshot)', quote: 'minions should replace each other in real time' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts withRecruitTrigger (refilled diff + shopArrivals); packages/ui/src/choreographer/compileTimeline.ts repeatPaceKeyOf (an eating tick is never paced); packages/ui/src/choreographer/resolveTiming.ts consume.refill; packages/ui/src/choreographer/projection.ts shopRefills; packages/ui/src/choreographer/shopRefillRow.ts; packages/ui/src/Recruit.tsx (eotRefills / eotRefillPending / heldConsume hides)' },
    ],
    contentIds: ['rune_shop_madness', 'dm_hydraskus'],
    currentBehaviour: 'Conforms, FIXED 2026-11-13. Before: the seven bites were paced like a Kringle repeat chain (about 2 s for seven 530 ms eats, the last ones overlapping at the end), and no refill was announced, so the row emptied on screen, later Demons ate cards nobody had seen, and the whole new row popped in at the commit.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2ShopMadnessBeats.test.ts', 'packages/ui/src/choreographer/shopMadnessBeats.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-GOLDENMONKEY-01',
    title: 'Golden Monkey: every 5 Refreshes, a Shop minion becomes a Golden Monkey',
    statement: 'Golden Monkey (Basic, 2, Set 2) reads the Indy meter: the `refresh` threshold ticks only when the player presses Refresh (a free one included; the fresh row of the turn and rune / spell / hero-power refreshes do not), cumulative and repeating. Every 5th tick REPLACES a random Shop minion (seeded; never a spell, Ruby, the Starform, a held offer or another Golden Monkey) with the Golden Monkey token (n3_goldenmonkey): the replaced offer returns to the pool and the Monkey takes its slot. With no minion to replace it fills a free slot. One meter per copy held. The row never grows, so Shop Madness keeps 6, and the Monkey wears the run-wide Shop buff like any Shop minion. The badge prints the live x/5.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner addition 2026-11-13 (Set 2 rune batch)', quote: 'when you refresh 5 times, replace a minion with a golden monkey. this uses the indy golden monkey mechanic' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts payRuneThreshold (replaceShopWith) + replaceShopOfferWith; packages/sim/src/reducer.ts roll (advanceRuneThresholds refresh)' },
    ],
    contentIds: ['rune_golden_monkey', 'n3_goldenmonkey', 'n3_indy'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2GoldenMonkeyRune.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-GOLDFORGRUB-01',
    title: 'Gold for Grub: every 7 Gold spent, a random friendly Demon consumes a random Shop minion',
    statement: 'Gold for Grub (Basic, Demon, 4, Set 2) rides the repeating `gold` threshold (the Dragon Hoard meter): every Gold spent ticks it, the remainder carries across turns, the doubled count of Big Spender is heard, and one spend that crosses 7 several times pays every crossing. Each trip a seeded-random friendly Demon on the board (All-types bodies count) consumes a seeded-random Shop minion (never a spell or a Ruby; the Starform counts, as for any Demon consume), through the shared Shop consume: the eater gains the Shop stats of the meal exactly as a normal Demon consume, every consume watcher hears it (Broodlord, Bottomless Banquet, Open Market, Empty Plate, Avarice), the eat plays the consume FX with the stat climb, and Shop Madness refills the eaten slot at once. With no Demon on the board or no minion in the Shop the trip still spends its 7 (the meter resets) but nothing is eaten and the rune does not fire. A Refresh that pays the 7th Gold bites the NEW row once it has landed, never the row rolling away. One meter per copy held. Shop-only (Gold is only spent in the Shop). The badge prints the live x/7.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner design 2026-11-13 (first named Infernal)', quote: 'when you spend 6 gold, a demon consumes a minion in the shop' },
      { kind: 'owner-handoff', ref: 'owner change 2026-11-13 (rename + cost of the meter)', quote: 'Infernal is renamed Gold for Grub and spends 7 Gold instead of 6' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts payRuneThresholdInner (demonConsumeShop) + grubBite / grubCanBite / flushGrubBites; packages/sim/src/reducer.ts roll (grubBitesDeferred)' },
    ],
    contentIds: ['rune_gold_for_grub'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2ShopRunesGrubQuarterDrunk.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-ENDOFQUARTER-01',
    title: 'End of Quarter: each card entering the Shop has a 30% chance (per copy) to cost 1 less',
    statement: 'End of Quarter (Basic, neutral, 3, Set 2, Shop-only). Every card that ENTERS the Shop rolls once per copy held, 30% each, for 1 Gold off its price: minions, row spells and the spell slot, whatever served it (the turn roll, every Refresh, a frozen top-up, a Shop Madness refill, a swap-in such as the Golden Monkey). The cards already in the Shop roll when the rune is taken. A card never re-rolls while it stays in the Shop, so a frozen card keeps its cut into the next turn; a second copy taken later adds only its own roll. Two copies can take 2 off one card. The cut stacks with every other discount (Wholesale, Hatchling Roost, Cadence, Lazarus) and the price never goes below 0; a free buy (Loyal Customer, Freedom) is simply free. Held (Displacement) offers and the Starform keep their own prices and never roll. The roll is seeded from the run seed and the card itself, so it never moves another draw and replays stay exact. The discounted price shows on the green discount coin. Opponent snapshots and combat are unaffected.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner design 2026-11-13 (End of Quarter)', quote: 'every shop slot has a 30% chance of being discounted by 1 gold' },
      { kind: 'code', ref: 'packages/sim/src/shop.ts rollEndOfQuarter (stampNewShopOffers + the spell slot) + quarterCutOf; packages/sim/src/reducer.ts offerBuyPrice + both spell buys' },
    ],
    contentIds: ['rune_end_of_quarter'],
    currentBehaviour: 'Conforms as of 2026-11-13 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2ShopRunesGrubQuarterDrunk.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-DRUNKSHOPKEEPER-01',
    title: 'Drunk Shopkeeper: every Ale cast adds +2/+2 to the permanent Shop buff, for the rest of the run',
    statement: 'Drunk Shopkeeper (Basic, Dwarf, 2, Set 2, Shop-only). Each Dwarven Ale cast in the Shop (any cast path: from hand, a rune or minion cast) adds +2/+2 per copy held (owner balance 2026-11-15; was +1/+1) to the run-wide permanent Shop buff (the Collections / Infernal Ink channel), so every minion in the Shop now AND every minion that enters the Shop afterwards (a Refresh, a new turn, a refill) has the running total, for the rest of the run (the Starform banks it too). It fires on an empty Shop as well: the next row carries it. A multiplied Ale (Bottomless Cask, Shared Pour, Last Call) pays once per cast, like every Ale trigger; Edward Keg-hands adds no cast since 2026-11-14 (R-EDWARD-01), so an Ale under Edward pays once. It stacks with every other Shop buff (Shop Madness: +3/+3 plus this) and never touches a price. An Ale cast in combat does nothing for it (a fight has no Shop). The text prints the live total it has given the Shop: "(Now +X/+X.)".',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner design 2026-11-13 (Drunk Shopkeeper)', quote: 'casting ales buffs your shop +1/+1 permanently' },
      { kind: 'owner-handoff', ref: 'owner rework 2026-11-14 (a lasting Shop buff)', quote: 'each Ale cast buffs the Shop, every minion that appears in the Shop afterwards has it too' },
      { kind: 'owner-chat', ref: 'owner rune balance pass 2026-11-15', quote: 'when you cast an Ale, Shop minions get +2/+2 permanently' },
      { kind: 'code', ref: 'packages/sim/src/set2RunesBasicTribal.ts drunkShopkeeperOnCast (applyRunShopBuff); packages/sim/src/recruit.ts castSpell; packages/sim/src/runeLiveState.ts + packages/ui/src/runeText.ts (live total)' },
    ],
    contentIds: ['rune_drunk_shopkeeper'],
    currentBehaviour: 'Conforms as of 2026-11-15 (balance pass: +2/+2).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2ShopRunesGrubQuarterDrunk.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-SET2-RUNE-SPELLAPPETITE-01',
    title: 'Spell Appetite: every spell cast, a random friendly Demon consumes a random Shop minion',
    statement: 'Spell Appetite (Epic, Demon, 3, Set 2, Shop-only). Every spell cast (a Shop spell, a Gift, a Ruby: the every-spell `anySpell` meter the Bubble Crown reads; a reward token is not a spell) trips it once, and each repetition of a multiplied cast is its own trip. Each trip is the Gold for Grub bite: a seeded-random friendly Demon on the board (All-types bodies count) consumes a seeded-random Shop minion (never a spell or a Ruby; the Starform counts), through the shared Shop consume, so the eater gains the Shop stats of the meal exactly as a normal Demon consume, every consume watcher hears it, the eat plays the consume FX, and Shop Madness refills the eaten slot. The bite lands right after the cast, on the row in front of it (only the Gold meter of Gold for Grub waits for a Refresh to land). No Demon on the board or no minion in the Shop: nothing is eaten and the rune does not fire. One meter per copy held, so two copies are two bites per spell. No badge (every cast pays).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner design 2026-11-14 (Spell Appetite)', quote: 'When you cast a spell, a random friendly Demon consumes a minion in the Shop.' },
      { kind: 'owner-handoff', ref: 'owner change 2026-11-14 (pool)', quote: 'Spell Appetite must be an EPIC rune, not Basic' },
      { kind: 'code', ref: 'packages/content/src/runes.ts EPIC_RUNES rune_spell_appetite (runeThreshold anySpell per 1, demonConsumeShop); packages/sim/src/recruit.ts payRuneThresholdInner + grubBite + noteSpellForCountRunes; packages/sim/src/reducer.ts Ruby branch' },
    ],
    contentIds: ['rune_spell_appetite'],
    currentBehaviour: 'Conforms as of 2026-11-14 (new content).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2SpellAppetiteRune.test.ts'], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: 'R-RUNE-TRAIL-01',
    title: 'A rune that buffs one of your units draws its trail from the rune to that unit, in every phase',
    statement: 'When a rune the player owns buffs a unit, the rune-buff-trail effect, in the rune\'s own colour, travels from the node of that rune (its rack badge, or the hero-power slot when the rune lives there) to the unit: on a Shop action, at End of Turn and in combat. The same effect, in gold, is the generic buff trail for a tribeless buffer. A spell with its own cast effect still replaces the trail, and an enemy rune, whose node is not on screen, keeps the sparkle alone. Trails that fire in the same moment sound once.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-13 (rune buff trail)', quote: 'i want to replace both with a single workbench effect' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-13 (rune buff trail)', quote: 'yes add the trail in combat too' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-13 (rune buff trail)', quote: 'its not playing the trail on seasoned ledger or kindlig' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-13 (rune buff trail)', quote: 'the sound shouldnt stack' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, the effects page, a rune buffing a minion: the trail takes the general colour of the rune (R-FX-RUNE-LOOKS-01)', quote: 'ok they are all done' },
      { kind: 'code', ref: 'packages/ui/src/buffFxRender.ts playRuneBuffTrail (the one call site + the sound gate); packages/ui/src/fx/runeBuffLabel.ts (which rune a buff label or a grown buff row names); packages/ui/src/Recruit.tsx (Shop action: runeBuffFxSeq effect; End of Turn: questTendril); packages/ui/src/useCombatReplay.ts (combat, beside rune-buff-unit)' },
    ],
    contentIds: ['rune_seasoned_ledger', 'rune_kindling'],
    currentBehaviour: 'Conforms as of 2026-11-13; in the rune\'s own colour from 2026-12-28, and the unit lights up as the trail reaches it. Before: a rune buff on a Shop action and in combat drew only the rune-buff-unit sparkle (Seasoned Ledger and Kindling showed no trail), and End of Turn drew a procedural gold tendril tuned outside the workbench. PARTIAL pin: the tests pin the rune lookup, the sound gate and the call sites by source text; nothing renders the trail in a browser.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/fx/runeBuffLabel.test.ts', 'packages/ui/src/buffFxRender.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-SET2-RUNE-SEQUENCING-01',
    title: 'Sequencing: three different spells cast, in any phase, give a copy of the first one; one sequence across phases',
    statement: 'Sequencing (Epic, Dragon, 3, Set 2). The run keeps ONE sequence of different spells. Every spell cast joins it unless its id is already there: a repeat neither counts nor resets. When the sequence reaches 3 different spells, a copy of its FIRST spell goes to the hand (one per copy of the rune held, under the normal hand cap; a full hand refuses it) and the sequence starts over, forever; the copy counts normally when cast. It counts every cast in the Shop (from hand, a Discover spell, a Ruby from hand, a rune or minion cast, End of Turn casts) and in combat (every caster that resolves through castInCombat, both sides), and the sequence carries between phases: the fight receives the run sequence, advances it per combat cast, pays a combat copy to the hand at that moment (a live toHand), and settle writes the final sequence back. A Gift, a reward token and Second Draft never join. The rune text and its n/3 meter show the sequence live on every surface, mid-fight included.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'owner design 2026-11-14 (Sequencing)', quote: 'When you cast 3 different spells, get a copy of the first one.' },
      { kind: 'code', ref: 'packages/core/src/runeSequencing.ts advanceSequence (the one rule); packages/sim/src/runeSequencing.ts sequencingOnCast (called from noteSpellForCountRunes); packages/core/src/combat/simulate.ts sequencingCombat (spellResolved, the runeSequence event, ShoutCarry.runeSequence); packages/sim/src/reducer.ts questCombatMods + settleCombat' },
    ],
    contentIds: ['rune_sequencing'],
    currentBehaviour: 'Conforms as of 2026-11-14 (new content). Judgement calls pending owner confirmation: Gifts never join the sequence; Rubies cast by an effect in combat (not a castInCombat cast) do not count, as in the Shop, where only a Ruby cast from hand counts.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeSequencing.test.ts'], lastVerifiedAt: '2026-11-14' },
  },
  {
    id: 'R-RUNE-PICK-ARMOR-01',
    title: 'A rune that says "Gain N Armor" gives that Armor once, the moment each copy is taken',
    statement: 'A rune with on-pick Armor (`RuneDef.armorOnPick`: Grudge 10, Hazard Pay 5) adds that Armor to the run the moment a copy is taken, whichever way it arrives (bought at a Runeforge, the copy from Rune of Duplication, a granted rune, God Mode), once per copy. It raises max Armor to fit so the bar shows it. It is the same Armor every other source gives: in a lobby the seat re-seeds from the run before the hit of each round, so it absorbs a lost round before Resolve. A banked re-fire of a reward never pays it again.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'owner rune balance pass 2026-11-15', quote: 'Grudge: cost 0, and Gain 10 Armor. Hazard Pay: Gain 5 Armor' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts applyQuestReward (gainRunePickArmor); packages/content/src/runes.ts armorOnPick; packages/content/src/schema.ts RuneDefSchema' },
    ],
    contentIds: ['rune_grudge', 'rune_hazard_pay'],
    currentBehaviour: 'Conforms as of 2026-11-15 (new behaviour).',
    example: 'Take Grudge with 5 Armor: you have 15 Armor. Lose the next round for 12: Armor drops to 3, Resolve is untouched.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2RunesEpicNeutral.test.ts', 'packages/sim/src/set2RunesBasicNeutral.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-BIG-SPENDER-ALL-01',
    title: 'Big Spender: every Gold-spent count counts each Gold twice, tally readers included',
    statement: 'With Big Spender held, each Gold you spend counts twice (three times with two copies) for EVERY mechanic that '
      + 'counts Gold spent, in the Shop and in combat: the "When you spend N Gold" / "Every N Gold spent" meters (minion Gold '
      + 'meters, the Gold rune meters, Spellslinging, Food for Gold, the Golden Ledger, Bulk Order, the Ancients\' Gold hooks), '
      + 'the "for each Gold spent this turn" readers (Baby Gastrid, Rope Wrangler, Patch Job, Rune of Spending, Nadja x War, Rayse '
      + 'x Fortune, mid-fight through the combat side and the snapshot), the run-long counts (Ancient Wanderer, Brackus x '
      + 'Genesis), Indy\'s recharge, Summit\'s 65 Gold lock and the "Spend N Gold" quest objectives. One place: the reducer\'s '
      + '`spendGold` adds the extra to `goldSpentExtra` / `goldSpentExtraThisTurn`, and every counter reads `countedGoldSpent` / '
      + '`countedGoldSpentThisTurn` (packages/sim/src/goldSpent.ts). The Gold actually paid and the real tallies `goldSpent` / '
      + '`goldSpentThisTurn` stay real: economy stats, match history, telemetry, achievements and the Gold fuse timer. Triggers '
      + 'that fire once per spend (Rune of the Brew, Nadja x Bonds, Bulk Order without a threshold) still fire once per spend. Every '
      + 'live text that prints a Gold-spent number prints the counted value.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (asked "does Big Spender work with Rope Wrangler")', quote: 'i think all "spend" mechanics should function in the same way, so yes it should. and we should word it appropriately' },
      { kind: 'code', ref: 'packages/sim/src/goldSpent.ts; packages/sim/src/reducer.ts spendGold' },
    ],
    contentIds: ['rune_big_spender', 'ropewrangler', 'dw_dorrin', 'patchjob', 'rune_spending', 'n2_wanderer'],
    currentBehaviour: 'Conforms as of 2026-11-17 (fix/big-spender-all-spend-counts). Before: the tally readers, Indy, Summit\'s lock and the quests read real Gold.',
    example: 'Big Spender held, 20 Gold spent this turn: Rope Wrangler casts Lasso 5 times (1 + 40 / 10), not 3.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/bigSpenderAllSpendCounts.test.ts', 'packages/ui/src/bigSpenderLiveText.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-BIG-SPENDER-PROC-01',
    title: 'Big Spender pulses once per turn, not on every Gold spent',
    statement:
      'Big Spender still counts every Gold spent twice (R-BIG-SPENDER-ALL-01), but its rune proc animation plays only on the '
      + 'first counted spend of each turn, not on every spend.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, 2026-11-17', quote: "big spender rune doesnt need to animate on every gold spent. it's distracting and overboard" },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts spendGold (procRuneId gated on goldSpentExtraThisTurn)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17. Before, the rune pulsed on every Gold spend.',
    example: 'Kev holds Big Spender and Refreshes four times in one turn: the rune pulses once.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/bigSpenderAllSpendCounts.test.ts'], lastVerifiedAt: '2026-11-17' },
  },
  {
    id: 'R-SET2-EPIC-1123-01',
    title: 'Deep Bond: a Mountainbond, and every Mountainbond pays every 5 Gold',
    statement: 'Deep Bond (Epic, Set 2, Dwarf or Kobold runs) grants one plain Mountainbond on pickup and makes EVERY Mountainbond the run owns (board, in hand, found later, Gilded too) pay every 5 Gold spent instead of its printed 8. One rule (goldSpentEvery) decides the payout, the meter under the minion and the number printed on the card, on every surface. No other Gold-spent minion changes. A second copy of the rune grants a second Mountainbond; the threshold stays 5.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'Get a Mountainbond. Your mountainbonds only need 5 gold spent to trigger.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts goldSpentEvery / applyGoldSpent; packages/ui/src/cardText.ts runeRewrittenText / stepProgress' },
    ],
    contentIds: ['rune_deep_bond', 'dw_mountainbond'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: cost 4; a second copy does not lower the 5 further.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts', 'packages/ui/src/set2EpicRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2-EPIC-1123-02',
    title: 'Golden Bell: a Gilded Bellringer Voss that gives no Triple Reward',
    statement: 'Golden Bell (Epic, Set 2) grants one Gilded Bellringer Voss on pickup. THAT copy (a mark on the instance, never on the card) gives no Triple Reward when played. Every other Gilded Bellringer Voss pays its Triple Reward as usual. The marked copy says so while it waits in hand.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'Get a golden Voss. It does not provide a triple reward when played.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts grantGildedPlayRewards + the grant reward\'s noTripleReward; packages/sim/src/state.ts BoardCard.noTripleReward' },
    ],
    contentIds: ['rune_golden_bell', 'n2_bellringer'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: cost 3; the mark skips everything that rides the play reward (Midas\' Gold Pouch, Membrance x Bonds\' extra rewards), and an exact copy of the marked minion keeps the mark.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts', 'packages/ui/src/set2EpicRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2-EPIC-1123-03',
    title: 'Uninvited Guests: Party Crashers also cast their Rubies on your Beasts',
    statement: 'Uninvited Guests (Epic, Set 2, Kobold or Beast runs) grants one Party Crasher on pickup, and every Party Crasher its side owns casts its Avenge Rubies (permanent, 3 each, 6 Gilded) on that side\'s Beasts as well as its Kobolds. A minion that is both is hit once. Either side of a fight, a served opponent included. Party Crasher prints Kobolds and Beasts while the rune is held.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'Get a Party Crasher. Their effect applies to beasts as well' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts avengePlayRubies; packages/core/src/combat/simulate.ts uninvitedGuestsFor; packages/sim/src/reducer.ts questCombatMods' },
    ],
    contentIds: ['rune_uninvited_guests', 'k_gemstorm'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: cost 4; a second copy of the rune grants a second Party Crasher and does not double the Rubies. An OPPONENT\'s Party Crasher still prints the base text (rune notes are player-side everywhere).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts', 'packages/ui/src/set2EpicRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2-EPIC-1123-04',
    title: 'Gilded Wings: a Gilded Transcendant that gives no Triple Reward',
    statement: 'Gilded Wings (Epic, Set 2, Dragon runs) grants one Gilded Transcendant on pickup. THAT copy gives no Triple Reward when played: the same instance mark as Golden Bell (R-SET2-EPIC-1123-02).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'Get a gilded Transcendant. It does not provide a triple reward when played.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts grantGildedPlayRewards + the grant reward\'s noTripleReward' },
    ],
    contentIds: ['rune_gilded_wings', 'd2_transcendence'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: cost 3.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts', 'packages/ui/src/set2EpicRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2-EPIC-1123-05',
    title: 'Double Tap: the first 3 targeted spells each turn cast twice',
    statement: 'Double Tap (Epic, Set 2): the first 3 TARGETED spells cast from hand each turn cast twice. A targeted spell is what Yazzus counts: a Shop spell with a target, a Ruby, an aimed Clue, Tower Shield or Whisper. Untargeted spells neither double nor spend one. The count resets each turn, and the rune prints how many are left. The extra cast is the rune\'s cast (its own visual), and the rune pulses only for a doubled cast.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'The first three targeted spells cast twice each turn.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts doubleTapCastMult / noteDoubleTapCast / runeExtraCasts (rubyCastCount, giftCastCount, spellCastsWithout)' },
    ],
    contentIds: ['rune_double_tap'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: cost 4; from hand only, like every cast multiplier (the from-hand gate, owner 2026-09-24), so it has no combat half; it multiplies with Yazzus; a second copy makes it three casts on the same 3 spells; spells cast before the rune was taken that turn count toward the 3.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET2-EPIC-1123-06',
    title: 'Spellmaiden: selling it multiplies your Shop spell power',
    statement: 'Spellmaiden (Epic rune, Set 2) grants the Spellmaiden token: neutral, Tier 4, 3/3, never in the Shop. Selling it doubles the run\'s Shop spell power (Gilded: triples it), the permanent stat bonus that "your Shop spells have +1 Attack" effects build. Nothing banked stays nothing. The card prints what its sale would add right now.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-handoff', ref: 'Owner screenshot, Claude Code session 2026-11-23 (six Epic runes for Set 2)', quote: 'Get a Spellmaiden. Spellmaiden: When sold, your current shop spell power is doubled. (Tripled when gilded)' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts onSellMultiplySpellPower; packages/content/src/cards/set2/neutral.ts n2_spellmaiden' },
    ],
    contentIds: ['rune_spellmaiden', 'n2_spellmaiden'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Builder readings the owner has not confirmed yet: the rune costs 3; only the banked spellBonus is multiplied, both Attack and Health. Hero amplify, Rune of the Crown, board spell auras and a one-shot next-spell bonus are not.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2EpicRunes1123.test.ts', 'packages/ui/src/set2EpicRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SET3-RUNE-REVIEW-01',
    title: 'Set 3 rune review board: 68 Set 2 runes join Set 3; Summit, Top Shelf, Spellstone, Tempo and Wildfire change everywhere',
    statement:
      'The owner review board (2026-11-23) adds 68 Set 2 runes to the Set 3 pool (their sets gain set3, they keep their '
      + 'other sets); the runes voted No stay out of Set 3. Edits apply in every set: Summit Discovers a Tier 7 minion on '
      + 'turns 9 and 11 only (bought later, it pays only the turns ahead); Top Shelf guarantees your top Tier at the top '
      + 'Tier (R-SET2RUNE-EN-01); Spellstone is a Basic rune (it lives in RUNES); Pair is renamed Tempo (id rune_pair kept); '
      + 'Wildfire has no Demon tag, so it is offered to any warband.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Set 3 Runes review board artifact, owner votes + notes 2026-11-23; follow-up rulings in the Claude Code session', quote: 'At tier 6 it guarantees a t6 unit. With this change it guarantees 2. (Both right most)' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (sets, Spellstone in RUNES, Tempo, Wildfire); packages/sim/src/reducer.ts SUMMIT_TURNS / guaranteeTopShelf' },
    ],
    contentIds: ['rune_summit', 'rune_top_shelf', 'rune_spellstone', 'rune_pair', 'rune_wildfire'],
    currentBehaviour: 'Conforms from 2026-11-23. Before: Summit paid every 2nd shop, Spellstone was Epic, Pair kept its name, Wildfire was Demon-gated, and none of the 68 were in Set 3.',
    example: 'Buy Summit on turn 6: Tier 7 Discovers open on turns 9 and 11, and nothing after.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set3RuneReview.test.ts', 'packages/sim/src/runes.test.ts', 'packages/sim/src/set2RunesEpicNeutral.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-WIZENED-1123-01',
    title: 'Wizened Gems: every 3 Shop spells, Rubies +1/+1 and a Ruby',
    statement: 'Wizened Gems (Basic, Set 2 and Set 3, Kobold runs): every 3 Shop spells cast improve the run\'s Rubies by +1/+1 (Rubies in hand grow too) and give one Ruby at the improved strength, once per copy held, repeating. A Shop spell is the R-SHOPSPELL-01 test: any caster, each repetition of a cast, never a Gift, Clue, Whisper or reward token. A Ruby counts only when the player casts it from hand while the Spellstone is held (each resolved cast; R-SPELLSTONE-01), so a Ruby never counts mid-fight. ONE running count crosses turns and phases: it pays the moment the third spell is cast in the Shop, at Start or End of Turn and mid-fight, on either side, and the count comes home from a fight. A cast its own payout sets off never counts, so it cannot feed itself. A full hand loses the Ruby and keeps the improvement.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23 (Wizened Gems / Petah / Furlboggen / Huntsman)', quote: 'Wizened Gems - 3 cost - when you cast 3 shop spells, improve your rubies by +1/+1 and get a ruby.' },
      { kind: 'code', ref: 'packages/core/src/runeWizenedGems.ts advanceWizenedGems; packages/sim/src/wizenedGems.ts wizenedGemsOnCast (noteSpellCast, countRubyAsShopSpell); packages/core/src/combat/simulate.ts wizenedGemsCombat' },
    ],
    contentIds: ['rune_wizened_gems'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Confirmed by the owner 2026-11-23: it repeats all game and the count carries between turns. Builder readings the owner has not confirmed yet: Gifts and Clues do not count (R-SHOPSPELL-01; the older spellCast-meter runes such as Spellmarket do count a Gift); the fight counts and pays too; a second copy doubles the payout, not the speed. With the Spellstone and 3 or more casts per Ruby (a Gilded Yazzus) each Ruby the player casts hands one back: a chain the player drives by hand, never one that runs by itself.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/wizenedRunes1123.test.ts', 'packages/ui/src/wizenedRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-WIZENED-1123-02',
    title: 'Petah: every spell you cast gives 3 other random Beasts +2/+2, improving by +2/+2 every 3 Shop spells cast',
    statement: 'Petah (Beast, Tier 4, 4/3, rune-only, from the Set 2 Beast rune of the same name): whenever its side casts a spell of any kind (the Matriarch definition, R-SPELL-MATRIARCH-01: Shop spells, Gifts and Clues, Whispers, Rubies; never a reward token), 3 different random other friendly Beasts gain +2/+2 (Gilded +4/+4), once per repetition of the cast (2 Beasts and +3/+3 before 2026-12-10). The grant IMPROVES by +2/+2 (Gilded +4/+4) for every 3 Shop spells this Petah has seen cast (owner 2026-12-10: "+2/+2 per 3 spells"); the improve counts the casts that reach an ordinary spell watcher, so a Ruby pays the buff but does not count; casts in a fight count for that fight; the buff is paid before the cast is counted (the 3rd spell pays the old amount), and the card text prints the current grant and the countdown. Never itself (R-TARGET-03). Shop and End of Turn gains are permanent, combat gains last the fight (R-BUFF-PERM). Only its own side\'s casts. A Ruby the Spellstone also counts as a Shop spell pays once, not twice.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23 (Wizened Gems / Petah / Furlboggen / Huntsman)', quote: 'Petah - beast t4 4/3 - when you cast a spell, give 2 random beasts +3/+3.' },
      { kind: 'owner-chat', ref: 'Owner ruling, same session, chosen from offered options: the Petah rune is Set 2 only, offered in runs with Beasts' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/beasts.ts b2_petah; packages/core/src/effects/arena.ts onSpellCastBuffRandomTribe; packages/core/src/combat/simulate.ts runeRubyCastCombat (combat Rubies); packages/sim/src/recruit.ts fireSpellCastWatchersForRuby' },
    ],
    contentIds: ['rune_petah', 'b2_petah'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Confirmed by the owner 2026-11-23: rune-only, Gilded doubles the numbers (the grant, not the 2 Beasts). Builder reading the owner has not confirmed yet: a Ruby counts in the Shop when the player casts it from hand (a Ruby a card or rune casts in the Shop is not a spell cast, as for Matriarch) and from any source in combat.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/wizenedRunes1123.test.ts', 'packages/ui/src/wizenedRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-WIZENED-1123-03',
    title: 'Furlboggen: a Ruby cast on it casts a Ruby on another minion of each type',
    statement: 'Furlboggen (Kobold, Tier 6, 8/6, rune-only, from the Epic rune of the same name, Set 2 and Set 3, Kobold runs): each Ruby cast on it, from any source in any phase, casts one Ruby (Gilded: 2) on one other random friendly minion of each type, the Fatecarver selection (R-ONE-PER-TRIBE-RANDOM-01): a dual-type minion fills both slots, an All-types minion takes its own, a minion with no type takes none. It never picks itself. Rubies cast by a Furlboggen never trigger any Furlboggen. Its combat Rubies last the fight unless the side makes combat Rubies permanent. A bounce is not a cast and does not trigger it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23 (Wizened Gems / Petah / Furlboggen / Huntsman)', quote: 'Furlboggen- kobold t6 8/6 - when a Ruby is cast on this, cast a Ruby on a minion of each type.' },
      { kind: 'owner-chat', ref: 'Owner ruling, same session, chosen from offered options: Rubies cast by a Furlboggen never trigger any Furlboggen, and it never picks itself' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts onRubyPlayedRubyEachType / oneOfEachType; packages/core/src/effects/factories.ts playRubyOn (the per-Ruby count); packages/sim/src/recruit.ts fireOnRubyPlayed (its own beat)' },
    ],
    contentIds: ['rune_furlboggen', 'k_furlboggen'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). Confirmed by the owner 2026-11-23: rune-only, a Gilded Furlboggen casts 2 Rubies per type. Builder readings the owner has not confirmed yet: while a Furlboggen is casting its Rubies, a Ruby some other card casts in answer does not trigger one either (the bound on every chain); a permanent Ruby on it (Boulderdash\'s shape) does not make its own Rubies permanent; it answers once per Ruby, so 3 Rubies in one cast are 3 answers.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/wizenedRunes1123.test.ts', 'packages/ui/src/wizenedRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-WIZENED-1123-04',
    title: 'Huntsman: any minion dying gives it +6/+6 permanently, double in the Shop',
    statement: 'Huntsman (Neutral, Tier 6, 12/12, rune-only, from the Epic rune of the same name, Set 2 and Set 3): ANY minion dying, friendly or enemy, gives each living Huntsman +6/+6 permanently (Gilded +12/+12), one gain per death, a Rise or Rebirth death included (R-SOULKEEPER-POOL-01, R-DEATH-RETURN-01). Combat gains carry home; a risen Huntsman is a combat-only copy (R-RISE-06). In the Shop, Start and End of Turn included, each death pays double: every Shop death pays once, at the one broadcast every Shop death path makes: a destroy (Shout, spell, Equipment, hero power, Ancient, rune), a destroy still pending when the fight starts, a Shop-fired Echo spray or damage, an Orbit devour. A sale is not a death, its own death pays it nothing, and a Huntsman already at 0 Health gains nothing.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23 (after the build started)', quote: 'Assumptions are correct. Huntsman should also count on destroys / deaths in recruit phase too' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23 (Wizened Gems / Petah / Furlboggen / Huntsman)', quote: 'Huntsman - neutral t6 12/12 - when any minion dies, gain +6/+6 permanently. Gains double in recruit phase.' },
      { kind: 'code', ref: 'packages/core/src/effects/arena.ts onAnyDeathGainSelf; packages/core/src/effects/echo.ts DEATH_WATCHER_FACTORIES; packages/sim/src/recruit.ts fireOnFriendDeath and the Shop damageAll verb' },
    ],
    contentIds: ['rune_huntsman', 'n2_huntsman'],
    currentBehaviour: 'Conforms as of 2026-11-23 (new content). The Shop\'s damageAll verb (a Shop-fired Blaster Echo) did not announce the bodies it killed to ANY death watcher before this change; now it does, like the Shop spray. Confirmed by the owner 2026-11-23: rune-only, enemy deaths and Rise deaths count, a sale does not, Gilded doubles. Not deaths in the engine, so they pay nothing (open for an owner ruling): a Shop minion Consumed, Devour Soul, the Devour hero power, a transform, a triple, a return to hand, a Funeral on Loan expiry. Builder reading the owner has not confirmed yet: in Duos a Huntsman hears every death in its own team\'s fight while its board is the one fighting, and nothing while it waits in reserve.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/wizenedRunes1123.test.ts', 'packages/ui/src/wizenedRunes1123Text.test.tsx'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-SOULTAXES-SET2-01',
    title: 'Soul Taxes is not offered in Set 2',
    statement: 'Rune of Soul Taxes is not in Set 2. It stays in Set 1 and Set 3, and a run that already holds it keeps it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23', quote: "remove soul taxes from set 2's offerings" },
      { kind: 'code', ref: 'packages/content/src/runes.ts rune_soul_taxes sets' },
    ],
    contentIds: ['rune_soul_taxes'],
    currentBehaviour: 'Conforms as of 2026-11-23. Before, it listed Set 2, gated to runs with Undead.',
    example: 'A Set 2 Epic forge, even one with Undead rolled, never shows Soul Taxes.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/derenor.test.ts', 'packages/sim/src/set3RuneReview.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-PROWESS-ANCIENT-SOC-01',
    title: 'Combat Prowess replays every Ancient Start of Combat at End of Turn, as a permanent Shop effect',
    statement: 'Rune of Combat Prowess ("Your Start of Combat effects also trigger at End of Turn") replays the picked Ancient pairing\x27s Start of Combat at End of Turn, like every other Start of Combat effect. Each replay follows its combat rule with Shop semantics: stat grants are permanent (Braum, Flint and Priestess x War, Braum x Bonds triple, Drakko x War, Gorun x Time Blade Mastery), keywords stay (Gorun x Genesis Ward and Flurry, Midas x War Ward), the gild is a real gild (Indy x Time right-most, Cindy x War left-most), the Shouts really fire (Auctioneer x Time edges, Drakko x Time left-most), Nadja x War\x27s Rally graft stays on the left-most minion and a later End of Turn grows that one graft, and a summoned copy is a real card that goes to hand when the board is full (Xerox x War, Brackus x War, whose plain copy to hand also comes). Random picks draw the run\x27s seeded cursor. Each replay is one beat sourced on the hero, named for the hero power. Not replayed: Magician x War (it needs the teammate\x27s board, which a run never holds in the Shop) and the unused socEnemyCopy primitive.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner bug report 2026-11-27 (Gorun with the Ancient of Genesis and Rune of Combat Prowess)', quote: 'combat prowess didnt trigger' },
      { kind: 'owner-chat', ref: 'Owner ruling 2026-11-27, chosen from offered options (which Ancient Start of Combat effects replay)', quote: 'All of them' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientSocShopReplays; packages/sim/src/recruit.ts socRuneReplaysOf' },
    ],
    contentIds: ['rune_combat_prowess'],
    currentBehaviour: 'Conforms as of 2026-11-27. Before, no Ancient Start of Combat was on the End of Turn replay list, so Combat Prowess did nothing for any pairing. Builder readings the owner has not confirmed yet: Nadja x War grows one Rally graft each End of Turn rather than stacking a new Rally; Twilight does not repeat these replays (the rune-replay rule).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/prowessAncientSoc.test.ts'], lastVerifiedAt: '2026-11-27' },
  },
  // ── Rune of the High King, the 8 Gold rider (owner 2026-11-29) ──
  {
    id: "R-RUNE-HIGHKING-01",
    title: "Rune of the High King: get a Dwarf King, Brill, and your Brills pay every 8 Gold spent",
    statement: "Rune of the High King gives a Dwarf King, Brill. While you hold it, every Brill you own pays on 8 Gold spent instead of the printed 10: the one it gave, any other, and a Gilded one. No other card's meter moves, and Deep Bond does not touch Brill. Brill prints 8 while the rune is held. This holds in every set that offers the rune.",
    domain: "runes",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30", quote: "Make the high king rune give a brill and brills only require 8 gold to trigger" },
      { kind: "card-text", ref: "rune_high_king", quote: "Get a **Dwarf King, Brill**. Your **Brills** only need **8 Gold** spent to trigger." },
      { kind: "code", ref: "packages/content/src/runes.ts rune_high_king (grant + the runeHighKing flag); packages/sim/src/recruit.ts goldSpentEvery (the one threshold rule)" },
    ],
    currentBehaviour: "Conforms from 2026-11-29. Before, the rune only gave the Brill. It is a Set 2 Epic rune, so it reaches live players; Cascades offers it too, by following Set 2.",
    contentIds: ["rune_high_king", "dw_brill"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/highKingRune.test.ts", "packages/ui/src/highKingRuneText.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  // ── Spellstone counts hand-cast Rubies only (owner 2026-12-01) ──
  {
    id: 'R-SPELLSTONE-01',
    title: 'Spellstone: only a Ruby the player casts from hand counts as a Shop spell',
    statement: 'Spellstone makes a Ruby count as a Shop spell only when the player casts it from hand: "you cast" is the player, never a minion or a rune. A Ruby cast by a card or a rune never counts as a Shop spell, in the Shop, at End of Turn or in combat, however many minions it lands on. Nothing is cast from hand in combat, so no combat Ruby is ever a Shop spell. The other half of the rune is unchanged and reaches every Ruby, whoever casts it: Rubies carry the run\'s Shop-spell bonuses.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-01 (player report: Spellstone with Earthbreaker counts differ by Ruby source)', quote: 'but it says "you cast" blazer is not the player, none are' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-01 (the ruling, chosen over counting every card-cast Ruby in every phase)', quote: 'make it hand-cast only, blazer stops counting' },
      { kind: 'card-text', ref: 'rune_spellstone', quote: '**Rubies** you cast from hand count as **Shop spells**. Your **Rubies** gain your **Shop spell** bonuses.' },
      { kind: 'fix-pr', ref: 'PR fix/spellstone-card-cast-rubies (2026-12-01): the combat Ruby primitive playRubyOn no longer fires castSpell for a Spellstone holder; the reducer\'s hand-Ruby branch stays the one caller of countRubyAsShopSpell' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts playRubyOn (no Shop-spell count); packages/sim/src/reducer.ts (hand-Ruby branch -> countRubyAsShopSpell); packages/sim/src/recruit.ts rubyStatBonus (the bonuses half, every Ruby)' },
    ],
    contentIds: ['rune_spellstone', 'k_blazer', 'dw_mountainbond', 'k_assembler', 'd2_scalechanter'],
    example: 'Spellstone, an Earthbreaker and a Blazer on a 4-minion board: Blazer\'s Rally casts 4 Rubies and Earthbreaker gives nothing. Cast one Ruby from hand in the Shop: Earthbreaker gives your Dragons +2/+2 once.',
    currentBehaviour: 'Conforms as of 2026-12-01. Before, the two phases disagreed: in combat every card-cast or rune-cast Ruby landing counted as a Shop spell (Blazer counted one per minion hit, a combat count the owner had asked for on 2026-07-31 and reversed with this ruling), while a Ruby a card cast in the Shop or at End of Turn (Mountainbond, Assembler) never counted. A hand-cast Ruby that repeats (a Prismcaster, a first-Ruby doubler) still counts once per resolved cast, as before. "You cast" keeps its any-caster meaning on other cards (Goldilox R-SHOPSPELL-01, Rosey): this ruling is about the Spellstone only.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/spellstoneCardCastRubies.test.ts', 'packages/core/src/combat/combatImprove.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-WAGES-BOARD-01',
    title: 'Compounding Wages pays the Dwarves on your board only, never a Dwarf in hand',
    statement:
      'Compounding Wages: "Every 10 Gold spent, give your Dwarves +2/+2 and improve this by +2/+2." The grant reaches '
      + 'the Dwarves on your board only; a Dwarf in your hand gets nothing. It still improves by +2/+2 on every payout. '
      + '"Your Dwarves" means the minions you control (the board).',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner planner balance plan 2026-12-01 (Compounding Wages note)', quote: 'this rune should not buff dwarves in hand' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (rune_compounding_wages buff target tribeBoard); packages/sim/src/recruit.ts advanceRuneThresholds (the tribeBoard branch)' },
    ],
    cardText: 'Every **10 Gold** spent, give your **Dwarves +2/+2** and improve this by **+2/+2**.',
    contentIds: ['rune_compounding_wages'],
    currentBehaviour: 'Conforms as of 2026-12-01 (balance/planner-2026-12-01). Before, it used the board-and-hand tribe grant, so Dwarves in hand were paid too.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeBatchAug20.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  // -- Rune of the Returning Pack: every 5 Beasts, with a live counter (owner 2026-12-03) --
  {
    id: 'R-RUNE-RETURNING-PACK-01',
    title: 'Returning Pack pays on every 5th Beast summoned in a fight and shows a live counter',
    statement:
      'Rune of the Returning Pack: "Whenever you summon 5 Beasts in combat, get a random Beast." It pays on every 5th '
      + 'friendly Beast summoned in one combat (5, 10, 15 ...), so it can pay several times a fight. An All-types minion '
      + 'and a dual-tribe Beast count; a non-Beast does not. The count resets every combat. Each copy held adds one more '
      + 'Beast per payout on the same meter. The rune shows its count toward the next payout (x/5) on its badge and in '
      + 'its text, live: it ticks on every Beast summon, drops to 0 on the summon that pays (it never holds full), and '
      + 'reads 0/5 in the Shop. Spectators, opponents and replays show the same number, and Skip lands on the final one. '
      + 'The text prints the threshold the rune actually uses: a run that armed it at 6 (before 2026-12-03) reads "6 Beasts" '
      + 'and x/6 on every surface, never the content default. Both combat sides count and pay identically: an enemy seat '
      + 'holding it logs the same ticks and payouts, and its Beasts land in that side\'s own hand grants.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'does it have a counter on it? if not make sure it does, and change it to \'whenever you summon 5 Beasts in combat, get a random Beast.\' so it can trigger multiple times in combat' },
      { kind: 'card-text', ref: 'rune_returning_pack', quote: 'Whenever you summon **5 Beasts** in combat, get a random **Beast**.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the summon chokepoint: packSummonTick + the runeMeter event); packages/sim/src/runeLiveState.ts returningPack; packages/ui/src/choreo/triggerCounts.ts runeProgress (meters); packages/ui/src/runeTally.ts; packages/ui/src/runeText.ts' },
    ],
    cardText: 'Whenever you summon **5 Beasts** in combat, get a random **Beast**.',
    contentIds: ['rune_returning_pack'],
    example: 'Four Gilded Mama Pups and Mirror March summon 15 Beasts in one fight: the badge reads 1/5, 2/5, 3/5, 4/5, 0/5 three times over and the rune hands you 3 random Beasts (6 with two copies).',
    currentBehaviour: 'Conforms as of 2026-12-03 (balance/returning-pack-5). Before, it read "After you summon 6 Beasts", paid every 6th, and had no counter anywhere (tallyCoverage exempted it as combat-local).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/returningPackMeter.test.ts', 'packages/ui/src/returningPackCounter.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-RUNE-GRAVE-REFRESHMENT-01',
    title: 'Grave Refreshment shows a live counter of Echoes toward its next free refresh',
    statement:
      'Rune of Grave Refreshment: "For every 2 friendly Echoes triggered in combat, gain a free refresh next turn." It '
      + 'shows its count toward the next free refresh (x/2) on its badge and in its text, live: it ticks on every '
      + 'friendly Echo trigger, drops to 0 on the one that pays (it never holds full), and reads 0/2 in the Shop because '
      + 'the count resets each combat. It is driven by the same runeMeter combat event as the Returning Pack, emitted '
      + 'at the one place the rune counts, so spectators, opponents, replays and Skip all read the engine\'s own number. '
      + 'The text prints the threshold the rune actually holds.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03 (the Returning Pack counter ask, extended to the twin meter)', quote: 'does it have a counter on it? if not make sure it does' },
      { kind: 'card-text', ref: 'rune_grave_refreshment', quote: 'For every **2** friendly **Echoes** triggered in combat, gain a **free refresh** next turn.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts (the Echo chokepoint: echoRefreshTick + the runeMeter event); packages/sim/src/runeLiveState.ts graveRefreshment; packages/ui/src/runeTally.ts; packages/ui/src/runeText.ts' },
    ],
    cardText: 'For every **2** friendly **Echoes** triggered in combat, gain a **free refresh** next turn.',
    contentIds: ['rune_grave_refreshment'],
    currentBehaviour: 'Conforms as of 2026-12-03 (balance/returning-pack-5). Before, it had no counter anywhere (tallyCoverage exempted it as combat-local).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/returningPackMeter.test.ts', 'packages/ui/src/returningPackCounter.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  // ── Crucible summons exact copies (owner 2026-12-03, Lemon's report) ──
  {
    id: 'R-RUNE-CRUCIBLE-EXACT-01',
    title: 'Crucible: after your last minion dies, summon exact copies of the minions it destroyed',
    statement: 'Crucible destroys your 3 left-most minions at Start of Combat. When your last minion dies, it summons EXACT copies of them, as they were the moment they were destroyed: current Attack and Health, keywords, buffs and enchantments, Gilded, and every per-instance field (Rubies on the minion, tallies, quest counters, copied or granted Echoes, welded parts). The copies land in the order they were destroyed and are real combat summons (summon grants and watchers apply). A full board drops the ones that do not fit. It fires once per combat; a Twilight pass banks its own three, which return with the first.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report relayed by the owner, 2026-12-03 (Lemon)', quote: 'gem carver with this didnt summon the thing with its rubies as stats when it came back' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03 (owner ruling)', quote: 'Make this rune say summon exact copies instead of resummon them. It should summon exact copies of the minions destroyed.' },
      { kind: 'card-text', ref: 'rune_crucible', quote: '**Start of Combat:** destroy your **3 left-most** minions. After your last minion dies, summon **exact copies** of them.' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts exactCopyBody (the capture shared with The Reclaimer) + landResummon; the Crucible bank and its wipe check in killOrReborn' },
    ],
    contentIds: ['rune_crucible', 'k_gemheart'],
    example: 'A Gem Carver with +6/+4 from Rubies is destroyed at Start of Combat (its Echo makes a 7/5 Golem). When your last minion dies, an 11/7 Gem Carver copy lands, and when it dies its Golem is 7/5 again.',
    currentBehaviour: 'Conforms as of 2026-12-03. Before, the bank kept only Attack, Health, keywords and Gilded, so the copy lost its buff ledger (a Gem Carver\'s Golem came back 1/1), its copied Echoes and its tallies, and it returned at full Health.',
    enforcement: { kind: 'scenario', refs: ['packages/core/src/combat/crucibleExactCopies.test.ts', 'packages/core/src/combat/twilightRuneSoc.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  // ── Broodpit is Avenge (5) (owner 2026-12-03, Rooks' report) ──
  {
    id: 'R-RUNE-BROODPIT-AVENGE5-01',
    title: 'Broodpit: Avenge (5), and it stacks with Duplication',
    statement: 'Broodpit reads "Avenge (5): summon 2 Imps with Taunt." Every 5th friendly death this combat summons 2 Taunt Imps, once per copy held, and Rune of Fury repeats it as for any Avenge. It stacks like every combat-flag rune: Rune of Duplication can copy it, the forge can offer a second copy, and both copies work. At Avenge (5), two copies (or one copy plus Fury) summon 4 Imps per 5 deaths, so the Imps no longer refill their own meter and the side can still lose. The threshold is engine code (BROODPIT_AVENGE), not snapshot data, so a recorded seat holding Broodpit fights at Avenge (5) from this change on.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03 (Rooks\' screenshot: two Broodpit badges beside Rune of Duplication)', quote: 'Rooks found another infinite exodia build that cannot lose. This is never an ok scenario.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03 (the ruling, replacing a first draft that made Broodpit unique)', quote: 'okay let\'s make it work with duplication and instead make it avenge (5) cause that\'ll remove the exodia portion of it right? that\'ll also retroactively fix the snapshot' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03 (ruling on the remaining 6+ Imps per 5 deaths loops)', quote: 'i dont think any hero can get those combinations of runes anymore, so it\'s fine' },
      { kind: 'card-text', ref: 'rune_broodpit', quote: '**Avenge (5):** summon **2 Imps with Taunt**.' },
      { kind: 'code', ref: 'packages/core/src/types.ts BROODPIT_AVENGE; packages/core/src/combat/simulate.ts runeAvenge(BROODPIT_AVENGE, \'runeBroodpit\'); packages/ui/src/runeTally.ts (the badge counter)' },
    ],
    contentIds: ['rune_broodpit', 'rune_duplication', 'rune_fury'],
    currentBehaviour: 'Conforms as of 2026-12-03. Before, it was Avenge (4): two copies summoned 4 Imps per 4 deaths and a fight could not be lost. OWNER-ACCEPTED (ruling 2026-12-03): 6 or more Imps per 5 deaths still loops to a draw at the iteration guard. That is two Broodpits plus Fury, one Broodpit plus two Furies, or three Broodpits. The owner left these unfixed because no hero can reach those rune combinations now. The test pins the current draw as documentation; do not change it without a new ruling.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/broodpitAvenge5.test.ts', 'packages/sim/src/ownerBatch0803c.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-RUNE-SPELL-TRIBE-BOARD-01',
    title: 'Scales and the Flagship buff the board only, never the hand',
    statement:
      'Scales ("Whenever you cast a Shop spell, give your Dragons +4/+5") and the Flagship (the same for your Dwarves, +2/+2) '
      + 'buff the matching minions on your BOARD only. A Dragon or Dwarf in your hand gets nothing: "your Dragons" are the '
      + 'ones you control, and minions you control are on the board (owner ruling 2026-11-14). Each copy held still pays once.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04 (Discord report)', quote: 'The rune "Scales" is applying to Dragons in hand like the Dwarf one does' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-14', quote: 'minions you control means board only' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts runeScales / runeFlagship (per-cast Shop-spell runes)' },
    ],
    contentIds: ['rune_scales', 'rune_flagship'],
    currentBehaviour:
      'Conforms since 2026-12-04. Before the fix both runes looped over board AND hand, so Dragons and Dwarves in hand grew '
      + 'with every Shop spell.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeSpellTribeBoardOnly.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-RUNE-FIRST-SHOP-SPELL-01',
    title: 'The first spell of the turn means the first Shop spell, wherever it falls in the turn',
    statement:
      'Every effect that reads the first spell you cast this turn (Recollection, Runic Refrain, Recurrence, Spellwheel Savant, '
      + 'Spellvault Drake, Comet Conductor, Intelligent) reads the first Shop spell you cast that turn. A Gift counts as a spell '
      + 'cast but is never that spell, and casting a Gift first does not use up the slot: the next Shop spell you cast is the '
      + 'first, even if it is your third cast. Once set it does not change for the rest of the turn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, Claude Code session 2026-12-09 (Recollection)', quote: 'i used a gift first and it broke it? i think it should say first shop spell, and should always grant the first shop spell that you cast that turn even if its the 3rd spell' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (the firstSpellThisTurnId record in the cast pipeline); packages/content/src/runes.ts rune_recollection; packages/ui/src/questText.ts' },
    ],
    contentIds: ['rune_recollection'],
    currentBehaviour: 'Fixed 2026-12-09. The record was written only on the turn\x27s very first cast, and a Gift counts as a cast, so a Gift cast first left no Shop spell recorded for the whole turn.',
    example: 'You hold Recollection. You cast a Gift, then Growth, then Apples. At End of Turn you get a copy of Growth.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/firstShopSpell.test.ts'], lastVerifiedAt: '2026-12-09' },
  },
  {
    id: 'R-RUNE-OPEN-APPETITE-01',
    title: 'With Open Appetite, an Appetite Agent can target a minion of any type, at every step of the aim',
    statement:
      'While you hold the rune Open Appetite, the Shout of Appetite Agent may target any friendly minion other than itself, '
      + 'whatever its type. The aim opens when your only other minions are not Demons, a pick on a minion that is not a Demon '
      + 'is accepted and that minion Consumes, and a re-fired Shout picks among every friend. Without the rune the Shout '
      + 'targets Demons only. Every check reads the same rule (effectiveTargetTribe), never the printed restriction alone.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report (Suulomade), 2026-12-09, relayed by Kevin', quote: 'Open Appetite isn\x27t working on my non-demons again.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts effectiveTargetTribe, hasShoutAimTarget, the recruit arena targetTribe; packages/sim/src/reducer.ts shoutAimLegal; packages/ui/src/Recruit.tsx (aim highlight)' },
    ],
    contentIds: ['rune_open_appetite', 'dm_agent'],
    currentBehaviour: 'Fixed 2026-12-09. The reducer pick check and the legal-target probe read the printed Demon rule, so the rune lit the targets in the aim but the pick was refused, and a board with no Demon opened no aim.',
    example: 'You hold Open Appetite and have one Beast. You play an Appetite Agent, aim at the Beast, and the Beast Consumes a minion in the Shop.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeCardKeyed.test.ts'], lastVerifiedAt: '2026-12-09' },
  },
  {
    id: 'R-RUNES-1210-01',
    title: 'The 2026-12-10 Outskirts runes: seven new runes, two moved to Basic, Griff\'s Nest joins',
    statement: 'Basic: Earthquaking (8, from 3 on 2026-12-24; get an Earthbreaker, your Earthbreakers trigger twice), Walk the Plank (3; get a Gangplank, your Gangplanks buff 3 different random friendly Dwarves), Orchestra (2; get a Conductor now and at the start of every turn), Good Boy (4; get a Kennelmaster, your Kennelmasters also give Health equal to the Attack they give). Epic: Mama Drake (3; each Shop spell you cast gives your board minions +4 Health, Shop only, per copy held), Sharpened Mugs (3; when a Dwarf gains Attack it gains +3 Health, Shop and combat), Symphony (4; get a Conductor, your Conductors trigger twice). "Trigger twice" is one extra fire and does not grow with extra copies of the rune. All seven are Set 2 runes; Sharpened Mugs is excluded from Cascades, which already has Sharpened. Griff\'s Nest is offered in The Outskirts as well as Cascades. Delayed Duplication and Ascension are Basic runes (Ascension costs 3). The Shop text of the changed minion prints the rune\'s change.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (balance batch 2)', quote: 'Good Boy - 4 cost - Get a Kennelmaster. Your Kennelmasters also give Health.' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-24, about Earthquaking', quote: "Change it's cost to 8" },
      { kind: 'code', ref: 'packages/content/src/runes.ts; packages/core/src/effects/factories.ts (runeHeldFor); packages/sim/src/recruit.ts (fireMamaDrake, sharpenedMugsShopPulse)' },
    ],
    contentIds: ['rune_earthquaking', 'rune_walk_the_plank', 'rune_orchestra', 'rune_good_boy', 'rune_mama_drake', 'rune_sharpened_mugs', 'rune_symphony', 'rune_griffs_nest', 'rune_delayed_duplication', 'rune_ascension'],
    currentBehaviour: 'Conforms since 2026-12-10. Builder readings the owner has not confirmed: Good Boy Health equals the Attack given; Mama Drake is Shop only; the trigger-twice runes do not stack.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balance1210.test.ts'], lastVerifiedAt: '2026-12-10' },
  },
  {
    id: 'R-S6-MENAGERIE-01',
    title: 'Season 1\'s Menagerie gives one minion of each type in the game',
    statement:
      'In Season 1, Menagerie can be offered in every game, whichever tribe sits out. It gives one random minion of each of that game\'s five tribes, never the same card twice, '
      + 'and its text names those five tribes in the Runeforge.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: 'this rune should always be present and should always include the 5 tribes in that game.' },
      { kind: 'code', ref: 'packages/content/src/runes.set6.ts rune_menagerie_set2; packages/sim/src/reducer.ts eachRunTribe; packages/ui/src/runeText.ts' },
    ],
    currentBehaviour: 'Conforms since 2026-12-21. Before, it never gave an Undead and gave a minion short whenever a named tribe sat out. The other sets keep their own Menagerie.',
    contentIds: ['s6_rune_menagerie_set2'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Runes.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-S6-RUNE-RULES-01',
    title: 'The runes Season 1 changes',
    statement:
      'Season 1 only; every other set keeps its own version. Deep Pockets: every 10 Gold spent gets a random Dwarf, with no per-turn limit. High King: gets a Dwarf King, Brill, and changes nothing else. '
      + 'Echoed Arrival: the first Echo minion played each turn triggers its Echo. Golden Handshake: a Gild gives your minions +3/+2, and each Gild improves that by +3/+2 for the rest of the game, combat Gilds included. '
      + 'Bastion: at Start of Combat the 2 left-most minions gain Ward, and one that already has Ward gains Resilient Ward. Bulwark Line: a lost Ward gives a random other friendly minion without a Ward one, 3 times per combat. '
      + 'Warm-Up: your minions have Rally: gain 1 Gold next turn. Grave Tithe: each Rise gives 1 Gold next turn. Gravedigger gives +3/+4. Night Watch: a Basic rune (owner 2026-12-24, "Move night watch to basic rune"); at Start of Combat every friendly Spear Warden gains Rise. '
      + 'Requiem has no limit. Second Wind: a Rise gives all of your minions +3/+2 permanently. Trade-In: the 3rd minion sold in a turn makes the next card bought free, once per turn; the charge waits if it is not used. '
      + 'Grave Tithe, Gravedigger, Second Wind, Requiem, Warm-Up and Golden Handshake work in the Shop too. Each copy held pays again.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21; the rule texts are the owner\'s on the Location Builder board', quote: 'go ahead and add the changes that we committed to the season 1 branch' },
      { kind: 'code', ref: 'packages/content/src/runes.set6.ts PATCHES; packages/core/src/season1Runes.ts; packages/core/src/combat/simulate.ts s1Rune; packages/sim/src/season1Runes.ts' },
    ],
    currentBehaviour: 'Conforms since 2026-12-21. Builder readings the owner has not confirmed: a Trade-In charge carries to the next turn; Bulwark Line picks its minion at random.',
    contentIds: ['s6_rune_deep_pockets', 's6_rune_high_king', 's6_rune_echoed_arrival', 's6_rune_golden_handshake', 's6_rune_bastion', 's6_rune_bulwark_line', 's6_rune_warm_up', 's6_rune_grave_tithe', 's6_rune_gravedigger', 's6_rune_night_watch', 's6_rune_requiem', 's6_rune_second_wind', 's6_rune_trade_in'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1RuneRules.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-S6-NEW-RUNES-01',
    title: 'The runes Season 1 adds',
    statement:
      'Aggressive: a friendly Beast that attacks takes 1 damage and gains +3/+3, twice, and is never killed by it. Armored Hide: a friendly Beast that takes damage gains +2/+2. '
      + 'Horned Up: a friendly Beast that attacks gives all friendly and summoned Beasts +3 Attack. Fated: each Shop spell cast gives one random friendly minion of each type +2/+3. '
      + 'Discoverability: Discover a Shop spell; every Shop spell Discovered while it is held casts twice, and the offer shows it. Insatiability: get a Devour Soul; a Devour Soul also gives the full stats to one more friendly minion. '
      + 'Grevlin Incorporated: get a Grevlin & Co.; yours need 2 Sells. Grim Fate: get a Grim with Rise. The four stat runes work in the Shop and in combat, permanent in the Shop and for the fight in combat. Each copy held pays again.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21; the rule texts are the owner\'s on the Location Builder board', quote: 'go ahead and add the changes that we committed to the season 1 branch' },
      { kind: 'code', ref: 'packages/content/src/runes.set6.ts NEW_RUNES; packages/core/src/combat/simulate.ts; packages/sim/src/season1Runes.ts; packages/sim/src/discoverPick.ts' },
    ],
    currentBehaviour: 'Conforms since 2026-12-21. In the Shop, a Beast attacking means its Rally firing.',
    contentIds: ['s6_rune_aggressive', 's6_rune_armored_hide', 's6_rune_horned_up', 's6_rune_fated', 's6_rune_discoverability', 's6_rune_insatiability', 's6_rune_grevlin_inc', 's6_rune_grim_fate'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1RuneRules.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-DEVOUR-DESTROY-01',
    title: 'Devour Soul destroys its target: a real Shop death',
    statement:
      'Devour Soul gives the chosen friendly minion\'s current stats to a random other friendly minion (one more per copy of Insatiability), then destroys it. '
      + 'That is a Shop destroy like any other: its Echo triggers, every "when a minion dies" effect hears it, the destroy runes (Gravedigger, Last Rites, Open Grave) count it, '
      + 'and a minion with Rise or Rebirth returns. Who gets the stats is settled before the death. It is cast once: no spell multiplier repeats it, and nothing "cast on this" on the destroyed minion (Reflector, Mirrorwing, Lorekeeping) answers it.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-26', quote: 'im wondering if devour soul should change to "Destroy a minion and give its stats to a friendly minion." so that it triggers death effects ... okay make the change' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts spellDevour, castSpell' },
    ],
    currentBehaviour: 'Conforms since 2026-12-26. Before, the minion was removed without dying: no Echo, no death watcher, no return.',
    contentIds: ['devour', 's6_rune_insatiability', 'n2_huntsman'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/devourDestroy.test.ts'], lastVerifiedAt: '2026-12-26' },
  },
  {
    id: 'R-S6-SMART-REFRESH-01',
    title: 'Smart Refreshes: 1 Refresh in 4 is helpful, the 6th is certain',
    statement:
      'While you hold Smart Refreshes, each Refresh you press has a 1 in 4 chance to be helpful, and the 6th since the last one always is; a second copy doubles the chance and is certain by the 3rd. '
      + 'A helpful Refresh gets one outcome, only one that helps now and never the same one twice in a row: a copy that makes a triple; plain copies of your board; all your most common type; all from the Tier above; all Shout minions; or one bonus for the whole Shop (stats equal to your Shop Tier, Ward, Rise, one Gilded minion, or 1 Gold off). '
      + 'It can also hold a Tier 7 minion (15%), a minion that only runes give (5%) and a free Gift in the spell slot (25%), each on its own. The Gilded bonus never picks a minion that cannot be Gilded. A Guiding Candle, Muster or Bargain Bin Refresh neither helps nor counts. Kept offers and the Starform are never touched.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22; the Shout outcome is from the owner\'s own card notes on the Location Builder board; the three extra chances are Claude\'s numbers', quote: 'I\'d use a 1 in 4 chance, guaranteed by the 6th. i like this.' },
      { kind: 'code', ref: 'packages/sim/src/helpfulRefresh.ts; packages/core/src/season1Runes.ts SMART_REFRESH; packages/sim/src/reducer.ts case roll' },
    ],
    currentBehaviour: 'Conforms since 2026-12-22. Shop only.',
    contentIds: ['s6_rune_smart_refreshes'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/helpfulRefresh.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-S6-SMART-REFRESH-FX-01',
    title: 'A helpful Refresh shows magic, never words',
    statement:
      'When Smart Refreshes makes a Refresh helpful, threads in the Refresh button\'s own blue-violet leave that button and run into each changed card, nearest first. Where one lands a clear ring and a soft mist leave the card\'s rim, and the ordinary card that was just dealt fades off the helpful one. Every card can be read throughout and it is over within 1.1 seconds, the cards themselves within 0.9. No text says what the Refresh did. It is heard twice and no more: one sound as the threads leave the button, and one clear ding as the first card is reached, however many cards change. '
      + 'When no changed card is on record, the same threads run into the whole row. '
      + 'It plays once per helpful Refresh, looks the same for every outcome, never plays on a restored run and never blocks a click.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22', quote: 'I don\'t want a text box saying the refresh result. It should just have a magic animation when it occurs that shows it was a helpful refresh' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22, on the first animation', quote: 'it needs to be SO much faster and it but less blotchy/swampy, more like a flash with sparks' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22, on the second animation', quote: 'this looks great, the rune hops in place though and raises when it activates, fix that please' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22, on the second version of the warble', quote: 'Warble Refresh: keep, tweak or kill. keep' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, picking the threads and mist on the effects page', quote: 'combine C and D, make the puff of color and threads the same color as the refresh button' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, playing it in the test build', quote: 'can we add a sound effect to the smart refresh? a sound when it triggers and when it lands on the units? just one sound, not repeated for each unit hit' },
      { kind: 'owner-chat', ref: 'Owner, 2026-12-28, on the first landing sound', quote: 'smart refresh lets have more of a "DING" sound' },
      { kind: 'fix-pr', ref: 'kcodea/ascent#3389' },
      { kind: 'code', ref: 'packages/ui/src/refreshWarble.ts; packages/ui/src/helpfulRefreshFx.ts; packages/ui/src/moveFx/looks.ts smart-refresh' },
    ],
    currentBehaviour: 'Conforms since 2026-12-28 (the streak from the rune and the bubble before that). The rune\'s badge keeps its own trigger pulse.',
    contentIds: ['s6_rune_smart_refreshes'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/refreshWarble.test.tsx', 'packages/ui/src/helpfulRefreshFx.test.tsx'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-S6-FORK-RUNE-01',
    title: 'A Season 1 rune counts and lights up like the rune it replaces',
    statement:
      'A Season 1 version of a shipped rune pulses its own badge when it fires, shows its counter, and a second copy pays twice, exactly like the shipped rune.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: 'go ahead and add the changes that we committed to the season 1 branch' },
      { kind: 'code', ref: 'packages/sim/src/state.ts heldRuneId, procRuneId; packages/sim/src/runeDup.ts runeStacksOf; packages/ui/src/runeTally.ts' },
    ],
    currentBehaviour: 'Fixed 2026-12-21. These three helpers compared exact ids, so a Season 1 rune that reused a shipped rune\'s code missed its badge pulse, its counter and its second copy.',
    contentIds: [],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1RuneRules.test.ts', 'packages/ui/src/season1RunesText.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-S6-REWARD-MINIONS-01',
    title: 'The minions only a Season 1 rune gives',
    statement:
      'Everything: Equip Disperse (3), which gives a different friendly minion this minion\'s current stats while it keeps its own. Elder Shrieker: Equip Shriek (3), which triggers every End of Turn effect you have, minions, runes and quests; with none it cannot be used and costs nothing. '
      + 'Wick: at Start of Combat it is an exact copy of the minion to its left, for that fight only; Wicks resolve left to right, and one with nothing to its left stays itself. N-Gin 1: at Start of Combat it gains the stats of both neighbours. Recycler: Sell a minion printed as Tier 2, get a random Tier 1 minion. '
      + 'Gilded: Disperse gives double, Shriek triggers twice, Wick\'s copy has double stats, N-Gin 1 gains double, Recycler gives 2. None of them is ever drawn from the Shop pool.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22; the texts and stats are the owner\'s on the Location Builder board', quote: 'okay bake the location planner into the season 1 branch' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/neutral.ts, dragons.ts; packages/content/src/equipment.ts DISPERSE, SHRIEK; packages/core/src/combat/wick.ts; packages/sim/src/recruit.ts' },
    ],
    currentBehaviour: 'Conforms since 2026-12-22. The Gilded versions are Claude\'s choice and wait for the owner.',
    contentIds: ['s6_n_everything', 's6_eldershrieker', 's6_n_wick', 's6_n_ngin1', 's6_recycler'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1PlannerBake.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-S6-NEW-RUNES-02',
    title: 'The second set of runes Season 1 adds or changes',
    statement:
      'Everything, Elder Shrieker, Wick, N-Gin 1 and Recycler each hand over the minion of that name. Carved Fate: a Gilded Fatecarver with no Triple Reward. S Tier Pot: a Great Pot now and each Start of Turn, and every Great Pot casts twice this game. Carnegie Hall: a Symphony for every 3 cards bought. '
      + 'Changed: Open Appetite costs 2; Five Banners costs 2 and gives +5/+5; Strange Caravan pays at End of Turn instead of Start of Turn.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22; the texts and stats are the owner\'s on the Location Builder board', quote: 'okay bake the location planner into the season 1 branch' },
      { kind: 'code', ref: 'packages/content/src/runes.set6.ts; packages/sim/src/recruit.ts recurringEotEffects' },
    ],
    currentBehaviour: 'Conforms since 2026-12-22.',
    contentIds: ['s6_rune_everything', 's6_rune_elder_shrieker', 's6_rune_wick', 's6_rune_ngin1', 's6_rune_recycler', 's6_rune_carved_fate', 's6_rune_s_tier_pot', 's6_rune_carnegie_hall', 's6_rune_open_appetite', 's6_rune_five_banners', 's6_rune_strange_caravan'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1PlannerBake.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-S6-ENGRAVE-SPELL-01',
    title: 'The Engrave spell lasts one fight',
    statement:
      'Engrave makes a friendly minion Engraved for the next combat only. What it gains in that fight stays, the way any Engraved minion keeps it. The keyword is gone after the fight and is never on the Shop card.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22; the texts and stats are the owner\'s on the Location Builder board', quote: 'okay bake the location planner into the season 1 branch' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/spells.ts s6_sp_engrave; packages/core/src/combat/bankedOpeners.ts' },
    ],
    currentBehaviour: 'Conforms since 2026-12-22.',
    contentIds: ['s6_sp_engrave'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1PlannerBake.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: "R-BOUNTY-EVOLVE-01",
    title: "Bounty Board pays when you complete a Quest and when a minion Evolves",
    statement: "Bounty Board reads \"When you complete a **Quest** or a minion **Evolves**, gain **3 Gold**.\" It pays 3 Gold per copy held, once for each completed minion Quest and once for each of your minions that Evolves. In the Shop the Gold arrives at once; for an Evolve at End of Turn or in a fight it arrives at the start of the next Shop. Evolve minions still are not Quests for anything else (R-EVOLVE-NOT-QUEST-01).",
    domain: "runes",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-27 (Bounty Board did not pay for Pocket Watch; asked whether it stays Quest-only or also pays when a minion Evolves)", quote: "Pay on Evolve too" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts settleMinionQuests, payBountyBoard; packages/content/src/runes.ts rune_bounty_board" },
    ],
    currentBehaviour: "Conforms from 2026-12-27. From 2026-12-19 until then an Evolve paid nothing. Tara's ascend (The Outskirts) is not an Evolve and pays nothing.",
    example: "With Bounty Board, three Pocket Watches that Evolve on the same sale give 9 Gold. Silverback Evolving in a fight gives 3 Gold at the start of the next Shop.",
    contentIds: ["rune_bounty_board", "n2_stopwatch"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/cascadesNeutrals.test.ts"], lastVerifiedAt: "2026-12-27" },
  },
  {
    id: 'R-RUNE-MIGHT-REAL-CAST-01',
    title: 'Rune of Might answers every spell, and its Might of Aeon is a spell you cast',
    statement:
      'Rune of Might: "Whenever you cast a spell, cast Might of Aeon." A Ruby is a spell, so every Ruby cast in the Shop phase or at End of '
      + 'Turn wakes it, whoever casts it, once per cast (a bounce is not a cast). The Might of Aeon it casts is a full cast: Cavern Fiend and '
      + 'everything else that counts spells counts it. Nothing cast while that Might of Aeon resolves wakes the rune again, so it never loops.',
    domain: 'runes',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, Claude Code session 2026-12-28 (Rune of Might, Cavern Fiend and Small Print on one board)', quote: 'it is not triggering a count of cavern fiend ... also it is not triggering off of rubies, even though the rune says spell and not shop spell.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (runeMightOnCast); packages/sim/src/reducer.ts (hand Ruby branch)' },
    ],
    contentIds: ['rune_might', 'k_gemgorge', 'dm_smallprint'],
    currentBehaviour: 'Conforms from 2026-12-28 in the Shop phase and at End of Turn. Before it the cast gave its stats but nothing counted it, and Rubies never woke the rune. Spells cast in combat do not wake it yet (cross-phase audit 2026-12-25, waiting on the owner).',
    example: 'With Rune of Might, one Ruby on a minion is 2 of the 3 casts Cavern Fiend needs.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeMightRealCast.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
];
