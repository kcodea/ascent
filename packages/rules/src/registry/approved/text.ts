/**
 * APPROVED RULES — domain `text`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const TEXT_RULES: GameRule[] = [
  {
    id: 'R-TEXT-01',
    title: 'A minion that casts a named spell prints the spell, not its value',
    statement:
      'A minion whose effect CASTS a named spell (Watcher, Soul-Lantern Hierophant, Anubis: "cast Lantern of Souls") '
      + 'prints the spell name and stops. It never restates what the spell does or the number it will produce; the '
      + 'spell is an associated card of the minion, and its hover preview carries the live, spell-power-aware value '
      + '— exactly as a Ruby is previewed from the Kobolds that cast it. The live-text rule for scaling values is '
      + 'satisfied by the preview, not by the caster.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-09 (Hierophant card review)', quote: 'the text should simply be "Avenge (3): cast Lantern of Souls" and then the lantern of souls should be a hover preview associated card, like a ruby.' },
      { kind: 'owner-chat', ref: 'CLAUDE.md, live-text rule — the sanctioned exception (owner ruling 2026-07-15)', quote: 'a minion that casts a named spell may name the spell and let the hover-preview of the spell show its live value, instead of restating it' },
    ],
    contentIds: ['watcher', 'u3_hierophant', 'anubis'],
    currentBehaviour:
      'Conforms — 2026-09-09: Watcher and the Hierophant lost their "— your Undead get +N" tails; `watcherText` (the '
      + 'helper that restated the Lantern value on Watcher) is retired to a no-op; `CARD_REF_EFFECTS` maps every '
      + 'named-spell caster factory (`rallyCastTribeAttack`, `deathrattleCastTribeAttack`, `avengeCastTribeAttack`) '
      + 'to its `spellId`, which is what the hover preview reads.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cardText.test.ts', 'packages/content/src/refPreview.test.ts'], lastVerifiedAt: '2026-09-09' },
  },
  {
    id: 'R-TEXT-02',
    title: 'A live-scaling card prints its current value on EVERY surface — shop offers, Discover, fly-ins and combat included',
    statement:
      'The live-text rule (CLAUDE.md, 2026-07-02) has no surface exceptions: a card whose printed magnitude depends '
      + 'on run state prints the current value wherever the card is shown — the shop row, a Discover option, a '
      + 'held or displaced offer, a conjured hand fly-in, the hand, the board, the end screen and the combat arena. '
      + 'A surface that shows the printed base while another shows the live value is a defect.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (bug report)', quote: 'revelers text needs to show their buff in shop or hand or anywhere you find them.' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx offerLiveTextParams + the shopViews memo (the run-scoped Spirit values threaded); packages/ui/src/Unit.tsx' },
    ],
    contentIds: ['sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler', 'sp3_luminary', 'sp3_kindled', 'sp3_nurturer'],
    currentBehaviour:
      'Conforms — 2026-09-10 (PR #1403). Three surfaces had dropped the shared Reveler value on the way to '
      + '`liveCardText`: the offer builder, the shop memo and the combat unit.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/renderedText.test.tsx', 'packages/ui/src/spiritText.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-TEXT-03',
    title: 'A served opponent\'s card prints — and fights with — its OWNER\'s values',
    statement:
      'A board served as an opponent carries every run-level scaler its owner had at capture, and both halves of '
      + 'the game honour them: the combat side fights with them (a served Kindled Sprite gains Attack for the Spirits '
      + 'its owner played), and the card text in the arena prints them (an enemy Vaultkeeper reads its owner\'s spell '
      + 'count, not the current player\'s and not the printed base). Per-instance display state rides the snapshot '
      + 'too. Only values the snapshot genuinely does not carry (Gold meters, Soulsman, Squirl Scout, rune flags) may '
      + 'fall back to base text on the foe side.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (bug report)', quote: 'i saw an opponent\'s vaultkeeper showed 2/2 as their buff instead of the actual value. can you do a pass to make sure we have full parity carry over for all cards in opponent snapshots?' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts enemyScalersOf (every run-level side field → CombatResult.enemyScalers); packages/sim/src/boardSide.ts sideFromSnapshot (spiritsPlayed / rubyCasts / revelerX threaded); packages/ui/src/Unit.tsx (foe reads enemyScalers)' },
    ],
    contentIds: ['d2_herzog', 'sp3_kindled', 'chefraag'],
    currentBehaviour:
      'Conforms — 2026-09-10 (PR #1404). `enemyScalers` had been a hand-picked five of the side\'s ~35 fields; '
      + '`spiritsPlayed` was never captured or threaded, so a served Spirit board\'s Kindled Sprite fought at 0.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/renderedText.test.tsx', 'packages/sim/src/snapshotFidelity.test.ts', 'packages/sim/src/docbot/snapshotFidelity.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-TEXT-04',
    title: 'A stat spell folds spell power and prints it live, in every Choose One branch',
    statement:
      'A spell that grants stats folds the run\'s spell power into what it grants, unless an owner ruling exempts '
      + 'that spell. Whatever it will actually grant is what it prints, on every surface: the card face, the shop '
      + 'offer, the hand, Discover and the Choose One window. A Choose One prints the live value of EVERY branch, '
      + 'not just the one the player ends up taking, so the choice is made on the real numbers.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Bug Board 23c340fb (owner report, 2026-09-22)', quote: 'crest of the climb not getting spell power buffs' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-12 (the Choose One half)', quote: 'if a Choose One spell is buffed, it should show the buffed spell numbers in the Choose One windows as well' },
      { kind: 'fix-pr', ref: 'PR #1619 (Crest of the Climb folds spell power) — packages/content/src/cards/set1/spells.ts (the `flat: true` exemption comes off both branches); packages/sim/src/recruit.ts spellDisplayText + chooseOneBranchText' },
    ],
    contentIds: ['crestclimb'],
    currentBehaviour:
      'Conforms as of 2026-09-22 (PR #1619). What each ref pins, so coverage is not overstated. The PRINTING half '
      + 'conforms: the derived sweep in `spellPowerText.test.ts` fails any spell whose factory folds spell power and '
      + 'whose text does not print it, and `chooseOneBranchText.test.ts` greens every folding branch and checks the '
      + 'printed number against the delta the real reducer lands. `chooseOneBoth.test.tsx` pins the EVERY SURFACE '
      + 'half (both branch texts render on every chain, the (Both) label, gilded magnitudes); it says nothing about '
      + 'spell power. The FOLDING half was unpinned until 2026-09-22: `flat: true` on a cast effect opts a grant out '
      + 'of spell power inside the factory, and both sweeps skip such a spell, so an exemption could be added with no '
      + 'owner ruling and no alarm. `spellPowerText.test.ts` now also pins the exemption list itself, to an exact set '
      + '(FLAT_EXEMPT), so a new `flat: true` fails until its ruling is written down. Crest of the Climb was the open '
      + 'case and closed on 2026-09-22 (PR #1619): both branches fold spell power now and their text greens, so its '
      + 'FLAT_EXEMPT entry is gone and `chooseOneBranchText.test.ts` asserts the greened values. The Set 3 Tower '
      + 'Shield keeps its exemption on the owner ruling of 2026-09-09.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/spellPowerText.test.ts', 'packages/sim/src/chooseOneBranchText.test.ts', 'packages/ui/src/chooseOneBoth.test.tsx'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-TEXT-05',
    title: 'Player-facing text never uses an em dash or a double hyphen',
    statement:
      'No player-facing string uses an em dash or a double hyphen as a clause separator. House style is one or two '
      + 'short plain sentences that say what the thing does first. This binds every surface the player reads: card '
      + 'and rune text, the keyword glossary, patch notes, screen labels and tooltips, and the helpers whose output '
      + 'only exists at run time (post-combat gains, quest lines, the rank sentences). Developer text is not bound.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-21 (writing style ruling)', quote: 'we do not ever use \'--\' in a description. you should never either. whenever you decide to write text that is player facing, write it in our writing style. clear language, to the point.' },
      { kind: 'fix-pr', ref: 'PR #1606 — packages/ui/src/noEmDashPlayerText.test.ts is the CI tripwire; the glossary, patch notes and screen labels were rewritten in the same PR' },
    ],
    currentBehaviour:
      'CONFORMS as of 2026-09-23. PR #1606 (2026-09-21) rewrote the keyword glossary, the patch notes and the screen '
      + 'labels; the 2026-09-22 sweep found 29 cards authored before the ruling still separating clauses with an em '
      + 'dash and froze them as a debt list; the 2026-09-23 sweep rewrote every one of them (20 live, 9 archived '
      + 'Celestials), 35 hero blurb / power texts, both Prismatic Pick Equipment texts and two Learn Ascent lines, '
      + 'each dash becoming a full stop and a new short sentence, or a comma where the clause was a real aside; no '
      + 'number, keyword, target or mechanic changed. `noEmDashPlayerText.test.ts` is now a FLAT BAN over every '
      + 'authored content string: every card in the global index (drawable, token, henchman, gift, archived), every '
      + 'rune in every pool, every hero name / blurb / power, every quest name, every Equipment text and Choose One '
      + 'branch, and every tutorial course string (titles, bodies, why lines, connector labels, seat names), beside '
      + 'the glossary, patch-note, screen-attribute, run-time helper and rank-sentence sweeps it already ran. The '
      + 'double-hyphen check is a bare `--` (it was ` -- ` with spaces). The Doc Bot text parser learned the new '
      + 'sentence forms in the same PR, so its parse coverage did not move.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/noEmDashPlayerText.test.ts'],
      lastVerifiedAt: '2026-09-23',
    },
  },
  {
    id: 'R-TEXT-06',
    title: 'A printed record accounts for every round played, draws included',
    statement:
      'Wherever the game prints a run record, the numbers add up to the rounds that were played. A fight where '
      + 'both boards wipe is a DRAW and is still a round, so a record that prints only wins and losses is wrong '
      + 'whenever a draw happened. Every surface prints the same shape through one helper: wins and losses, plus '
      + 'a third number only when there was a draw.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (bug report on a Career row)', quote: 'this was a 14 round game, why is my record 8-3? fix that.' },
      { kind: 'code', ref: 'packages/ui/src/leaderboardData.ts recordText (the one helper); packages/ui/src/Career.tsx (the match row); packages/ui/src/HudBar.tsx (the in-run plaque); packages/core/src/combat/simulate.ts (both boards wiped = draw)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22. The Career match row and the in-run HUD plaque printed wins-losses and dropped '
      + 'draws, so a 14-round run with three draws read as 8-3. Both now call `recordText`, the helper the '
      + 'Leaderboard and Hall rows already used; the end screen already carried its own draw suffix.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/Career.test.tsx', 'packages/ui/src/ladderPages.test.tsx'], lastVerifiedAt: '2026-09-22' },
  },
  {
    id: 'R-TEXT-07',
    title: 'A hero power on a schedule prints its countdown',
    statement:
      'The live-value rule covers hero powers, and a power that fires on a SCHEDULE has a live value even when '
      + 'its magnitude is fixed: when it next fires. A scheduled power prints the countdown beside its rule, and '
      + 'says so plainly on the turn it fires, so a player never has to count turns to know what this shop brings. '
      + 'The countdown reads the same expression the reducer schedules on, so the two cannot drift.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22', quote: 'kindness hero power needs turn counter text' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts heroPowerText (the greatPresence branch); packages/sim/src/reducer.ts (the `wave % 4 === 0` schedule it reads)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-09-22. Kindness (Great Presence, a Gift Discover every 4th turn) printed a bare rule '
      + 'with no countdown; it now prints the turns remaining, and This turn on the turn itself. Odelle and '
      + 'Tempest already carried countdowns for their improving grants, which is the same rule for a magnitude.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/gifts.test.ts'], lastVerifiedAt: '2026-09-22' },
  },
  {
    id: 'R-TEXT-08',
    title: 'A printed number keeps moving during combat',
    statement:
      'The hard live-text rule does not pause for the fight. Whenever a card\'s magnitude depends on state the '
      + 'COMBAT changes (spell power gained mid-fight, an escalating spell improving itself, a counter a combat '
      + 'event feeds), every surface that prints it (hand, board, arena, a grant flying in) must show the value it '
      + 'would produce at that moment of the fight, and must land on exactly the number settle banks. The live '
      + 'value is DERIVED from the event log the simulator already emits, never computed by the UI, and the '
      + 'derivation is display-only: it may never reach the cast math.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (live spell text report)', quote: 'front to backs text/maybe all spells? not updating in real time from buffs in combat.' },
      { kind: 'fix-pr', ref: 'Live spell text + Voicekeeper fix — packages/sim/src/reducer.ts (the display-only previews are exempt from the phase guard), packages/sim/src/recruit.ts (spellAttackBonusLive / spellHealthBonusLive / spellEscalationLive), packages/ui/src/Recruit.tsx, packages/ui/src/Unit.tsx' },
    ],
    currentBehaviour:
      'Conforms for spell power and for escalating spells as of 2026-09-22. The root cause was not the readouts: '
      + 'the reducer\'s phase guard admitted only resolveCombat / settleCombat while the phase was combat, so ALL '
      + 'five display-only combat previews (escalation, spell power, spells cast, friendly deaths, blade attacks) '
      + 'were silently swallowed at exactly the moment the replay dispatched them. Yirin\'s Attunement, Cindara\'s '
      + 'Hoard and Gorun\'s Blade Mastery pills were frozen for the same reason and are fixed by the same change. '
      + 'Spell power additionally had no text channel at all: the narration drove a flourish and a card pop while '
      + 'the printed number stayed at its pre-combat value. The live value is published as an ABSOLUTE FOLD over '
      + 'the events played so far, never as a per-event bump (review 2026-09-22): a bump is only correct when '
      + 'every beat plays exactly once, and Skip, a seek and a mid-fight Save & Quit each break that, leaving a '
      + 'readout that no longer equals what settle banks. deserialize clears all five previews for the same '
      + 'reason. PARTIAL beyond these: rubyBonus, growthBonus, '
      + 'clueBonus, starCrashBonus, undeadBuyAtk, cardBuffs and impAura are settle-only carry-backs read raw by the '
      + 'combat surfaces and are stale in combat by the same mechanism. Their follow-up is scoped separately.',
    example:
      'Chorus Drake Rallies eleven times in a fight, each Rally giving your Shop spells +1 Health. A Front to Back '
      + 'held in hand must read its Health up by 11 by the end of the fight, not snap to it when the shop reopens.',
    contentIds: ['fronttoback', 'd2_chorus', 'b2_quil'],
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/liveSpellTextInCombat.test.ts', 'packages/sim/src/heroPillReadouts.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-TEXT-09',
    title: 'A minion that triggers when IT is sold prints the Sell keyword',
    statement:
      'Sell is a keyword. Every minion whose effect fires on the onSell trigger (an effect on the minion being sold) '
      + 'prints the keyword form "Sell: …" in place of a "When you sell this" sentence, the word is highlighted in card '
      + 'text on every surface, and the hover pill and Compendium carry the definition. BROADENED 2026-10-21 (owner): the '
      + 'pill also raises on every other capitalised Sell mention (R-TEXT-SELL-CAPS-01): a card that reacts to selling '
      + 'ANOTHER minion ("When you Sell a minion"), a spell that Sells a minion, a price line ("Sells for 2 Gold"). Its '
      + 'one-line definition covers both meanings: "Return a minion to the Shop for Gold. "Sell:" effects trigger when '
      + 'this minion is sold." Lower-case "sell" / "sold" never raise it. Text only: no effect, trigger or parameter changes.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-23', quote: "i want to make Sell a keyword. any card that operates on a 'When you sell this' should now say 'Sell: xyz' with sell being a highlighted keyword. no mechanical change, just text and keyword updates. put a pill in for Sell that says 'Triggers when this minion is sold.'" },
      { kind: 'owner-chat', ref: 'Owner 2026-10-21 (broaden the Sell pill)', quote: 'broaden it so the pill also shows on "When you Sell" texts (and other Sell mentions)' },
      { kind: 'code', ref: 'packages/ui/src/keywordGlossary.ts (the sell entry: name Sell, aliases Sells / Selling, case-sensitive word match); packages/ui/src/detectCardKeywords.ts + packages/ui/src/termColour.ts (the pill + the colouring read `match`); packages/sim/src/docbot/textParse/lexicon.ts (TRIGGER_LEXICON "Sell:" → onSell)' },
    ],
    contentIds: ['hoardwhelp', 'salvatore', 'd2_riverdrake', 'k_beggy', 'k_pouchpincher', 'n2_salesman', 'sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    currentBehaviour:
      'Conforms as of 2026-09-23. Hoard Whelp already printed "Sell: get 6 Gold"; Salvatore McKlusky, River '
      + 'Drake, Beggy, Cheap Date, Traveling Salesman and the three Revelers moved from "When you sell this, …" to '
      + '"Sell: …" (the Revelers live-value helper in packages/ui/src/cardText.ts moved with them). The glossary '
      + 'entry raises the pill and colours the word; the parser already read "Sell:" as onSell.',
    example:
      'Beggy reads "Sell: get 2 Rubies." with Sell highlighted and the Sell pill. Arcane Behemoth reads "When you Sell a '
      + 'Demon, this gains its stats." and, since 2026-10-21, shows the same Sell pill.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/detectCardKeywords.test.ts', 'packages/ui/src/termColour.test.tsx', 'packages/ui/src/keywordGlossaryCoverage.test.ts'],
      lastVerifiedAt: '2026-10-21',
    },
  },
  {
    id: 'R-TEXT-10',
    title: 'A minion given Rise says Rise in its text',
    statement:
      'When a minion HAS Rise right now but its printed card does not (Rise was granted: Lord of the Risen\'s '
      + 'Undying, Last Stand, a Shout or Echo that gives Rise, an Ancient of Death regain), its card text ENDS with '
      + '"Rise." (after the printed mechanic, which keeps the lead and its pill) in the bold keyword style printed Rise cards use, on every surface: shop, board, hand, inspect, '
      + 'end screen and combat. It follows the CURRENT keyword: once the minion Rises the combat card drops it, and '
      + 'a regained Rise brings it back. A card that already prints Rise is never doubled, and a card with no text '
      + 'reads just "Rise.".',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Deathswarmer given Rise by Undying)', quote: 'do you think we should add Rise as text when a minion is given it? i think so' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (Rise placement)', quote: "showing rise is good, but show it at the end so it doesn't replace the minion's main mechanic pill. showing at the end makes sense since it is a granted effect" },
      { kind: 'code', ref: 'packages/ui/src/cardText.ts (withGrantedRise); packages/ui/src/instView.ts (liveCardText reads LiveTextParams.keywords); packages/ui/src/Unit.tsx (passes u.keywords)' },
    ],
    contentIds: ['deathswarmer', 'u3_poochy', 'drone'],
    currentBehaviour:
      'Conforms as of 2026-09-26. Before, a granted Rise showed only as the keyword pill and in the glossary side '
      + 'panel; the text still read the printed card ("Shout: give your Undead Aura +1 Attack.").',
    example:
      'A Deathswarmer given Rise by Undying reads "Shout: give your Undead Aura +1 Attack. Rise." After it Rises in '
      + 'combat it reads "Shout: give your Undead Aura +1 Attack." again. Rising Pup still reads "Taunt. Rise."',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/grantedRiseText.test.tsx'],
      lastVerifiedAt: '2026-09-26',
    },
  },
  {
    id: 'R-TEXT-11',
    title: 'Squirl Scout prints its current grant in combat, moving as it grows mid-fight',
    statement:
      'Squirl Scout\u2019s printed grant is the run-wide value it would give right now. When a Squirl Scout Shout fires '
      + 'in combat and improves that value, every Squirl Scout\u2019s text (on the combat board, and on the board and in '
      + 'hand) shows the new number on that beat, not the number the fight started with. The live number is exactly '
      + 'what settle banks. Scrubbing, skipping or resuming a saved fight lands on the same number (it is a fold of '
      + 'the fight log, never a per-beat bump).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-26 (#1755 known gap: Squirl Scout\u2019s printed number in combat still showed the start-of-fight value)', quote: 'write these into the oracle after fixing' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts battlecryScoutSpread (improve event with `scout`); packages/ui/src/runBuffs.ts combatPreviewFold.scout; packages/sim/src/recruit.ts squirlScoutBuffLive; packages/ui/src/Unit.tsx + Recruit.tsx' },
    ],
    cardText: '**Battlecry:** Give a friendly minion **+1/+1**. Repeat for every Beast you own. Every Squirl Scout played improves this by **+1/+1**.',
    contentIds: ['squirlscout'],
    currentBehaviour:
      'Conforms, FIXED 2026-09-26: the combat text read the frozen run value, so after #1755 made the Shout grow the '
      + 'value mid-fight the printed number lagged until settle.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/squirlScoutLiveText.test.ts'], lastVerifiedAt: '2026-09-26' },
  },
  {
    id: 'R-MEDAL-01',
    title: 'A minion with a Sell effect shows the Sell medallion',
    statement:
      'Every minion whose own effect fires when it is sold (the onSell trigger, printed "Sell: …") shows the Sell '
      + 'medallion at the base of its frame. When the card has other mechanics too, the medallion goes to the one '
      + 'its text mentions FIRST, and the "Sell:" lead counts as a mention of Sell, so a card that opens with '
      + '"Sell:" always shows Sell, whatever it Discovers, casts or does at End of Turn afterwards.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-25 (Traveling Salesman medallion report)', quote: 'travelling salesman should have the sell medallion' },
      { kind: 'fix-pr', ref: 'fix/traveling-salesman-sell-medallion — packages/ui/src/mechanics.ts (the sell entry\'s termRe now matches "Sell:"), packages/ui/src/mechIcon.ts (resolveMech orders by first text mention)' },
    ],
    contentIds: ['n2_salesman', 'salvatore', 'hoardwhelp', 'd2_riverdrake', 'k_beggy', 'k_pouchpincher', 'sp3_flamereveler', 'sp3_tidereveler', 'sp3_grovereveler'],
    currentBehaviour:
      'Conforms as of 2026-09-25. When R-TEXT-09 (2026-09-23) moved Sell cards from "When you sell this, …" to '
      + '"Sell: …", the Sell mechanic\'s text matcher still looked only for "when you sell". A single-mechanic Sell '
      + 'card still showed Sell, but on a multi-mechanic card the other term won the ordering: Traveling Salesman '
      + 'and Salvatore McKlusky showed Discover, Hoard Whelp showed End of Turn. The matcher now also reads "Sell:".',
    example:
      'Traveling Salesman ("Sell: Discover a minion you control exactly one copy of.") shows the Sell medallion, '
      + 'not the Discover star.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts'],
      lastVerifiedAt: '2026-09-25',
    },
  },
  {
    id: 'R-MEDAL-GRANTED-01',
    title: 'A granted trigger shows on the medallion when no printed badge outranks it',
    statement:
      'The medallion at the base of a minion\'s portrait is chosen from its printed mechanics PLUS the triggers that '
      + 'body was granted (a Seed\'s Drake Pup Echo, temporary or kept by Hum; a copied Echo; a Shop, rune or Start of '
      + 'Combat graft; the Auctioneer\'s Rally), under the same precedence as printed ones. A minion whose printed badge '
      + 'outranks the grant keeps it (a Watcher eye always outranks an Echo, R-MEDAL-EYE-01); a minion with no badge wears '
      + 'the granted one. It holds on every surface (Shop, '
      + 'board, hand, combat, inspect, stored and scouted boards, Versus) and drops the moment the grant expires.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-15 (Hum with a kept Seed showed no badge)', quote: 'hum with the echo whisper on it should get the echo badge, same for other minions that dont have a badge that takes precedence' },
      { kind: 'fix-pr', ref: 'fix/granted-trigger-badge — packages/ui/src/grantedTriggers.ts + mechIcon.ts (resolveMech folds granted triggers), MinionSnapshot.grantedTriggers (core snapshot)' },
    ],
    contentIds: ['d3_hum', 'd3_gardener', 'w3_seed', 'gravetwin'],
    currentBehaviour:
      'Conforms as of 2026-10-15. The medallion used to read the printed card only, so Hum carrying four kept Seed '
      + 'Echoes showed no badge. Known gap: a trigger grafted DURING a fight (Grave Body, Contract Rewrite) does not '
      + 'move the medallion in that fight, since combat emits no event for the graft itself; it shows wherever the body '
      + 'carries it into a later surface.',
    example:
      'Hum with "Echo: Summon a 3/3 Drake Pup with Taunt (x4)" shows the Echo medallion; Haven Drake given the same '
      + 'Echo keeps its Shout medallion.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/grantedMedallion.test.tsx'],
      lastVerifiedAt: '2026-10-15',
    },
  },
  {
    id: 'R-MEDAL-EYE-01',
    title: 'The Watcher eye outranks Echo on the medallion, printed or granted',
    statement:
      'When one body has both a Watcher trigger (the eye: it reacts to other minions or your actions) and an Echo, '
      + 'printed or granted, the medallion shows the eye, whatever the text order. The eye takes the Echo\'s place in '
      + 'the usual precedence (text order, then keyword order, then the global order), so a badge that already beat the '
      + 'Echo, such as a Shout that leads the text, still wins. A Watcher given an Echo (a Seed, a copied Echo, a graft) '
      + 'keeps its eye (amends R-MEDAL-GRANTED-01, under which the granted Echo took the gem).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-10-15 (after #2104: a Watcher given an Echo switched to the Echo badge)', quote: 'eye should win > echo' },
      { kind: 'code', ref: 'packages/ui/src/mechIcon.ts (MEDALLION_OUTRANKS in resolveMech)' },
    ],
    contentIds: ['spore', 'sergeant', 'ashen_heir', 'k_alchemist', 'dm_jumbo'],
    currentBehaviour:
      'Conforms as of 2026-10-15. Printed cards whose badge changed from Echo to the eye: Sporeling, Sergey, Ashen Heir. '
      + 'Alchemist Brisbane (Shout and Rally, plus a Gold-spent watch) keeps its Shout.',
    example:
      'Sergey ("Echo: give your minions +2 Health. Improve this whenever Sergey gains Attack.") shows the eye, not the '
      + 'Echo. Enigma given a Seed\'s Echo keeps its eye.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts', 'packages/ui/src/grantedMedallion.test.tsx'],
      lastVerifiedAt: '2026-10-15',
    },
  },
  {
    id: 'R-TEXT-ANCPREVIEW-01',
    title: 'The Ancients preview shows every Ancient name and effect in full, never clipped',
    statement:
      'The hover preview of the Ancients (the scroll-to-browse panel beside the hero power) sizes its page area to the '
      + 'tallest Ancient page for that hero, so a two-line name plus a long effect is always fully visible, and the panel '
      + 'keeps one height while browsing. It stays inside the viewport (its real height is read once when it opens).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-27 (Ancient of Genesis preview clipped)', quote: 'also fix this text error - the full text should show' },
      { kind: 'code', ref: 'packages/ui/src/ancients/AncientPreview.tsx (the invisible sizer of every page; H read once); packages/ui/src/ancients/ancients.css .anc-pv-stage one-cell grid' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-27: the stage was a fixed 420px with absolutely positioned pages, so Genesis text ran past the bottom.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/ancients/ancientPreviewFit.test.ts'], lastVerifiedAt: '2026-09-27' },
  },
  {
    id: 'R-TEXT-REFPREVIEW-01',
    title: 'A hover preview chain always sits fully on screen, whichever slot it opens from',
    statement:
      'Every hover preview that shows a chain of cards (a Runeforge rune with the card it grants and the spell that '
      + 'card casts; a Shop, hand or warband card with its referenced cards; a quest card; the hero power preview) is '
      + 'placed from its REAL rendered size: to the right if it fits, else to the left, else centred, with the top '
      + 'clamped. No card of the chain is ever cut off by a screen edge. The size is read once when it opens, never per frame.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Tester IonLime via the owner, 2026-10-08', quote: "minor UI complaint, I can't read the Lasso spell when the Rune of Lassoing is the rightmost rune" },
      { kind: 'fix-pr', ref: 'fix/rune-hover-preview-edge: packages/ui/src/useFitRefPopup.ts, packages/ui/src/refPreviewPlacement.ts (fitRefPopup), RuneCard.tsx, QuestCard.tsx, Card.tsx, StatusBar.tsx' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-10-08: each surface placed its popup from an estimated width (the rune card used 0.82 of '
      + 'its own width per previewed card), which ran far short of the plated cards, so the chain never flipped and '
      + 'the Lasso spell ran off the right edge.',
    example: 'At 1440 wide, hovering the Lassoing in the rightmost forge slot shows Rope Wrangler and Lasso to its left.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/refPreview.placement.test.ts'], lastVerifiedAt: '2026-10-08' },
  },
  {
    id: 'R-TEXT-ANNOUNCER-01',
    title: 'An announcer line never names a value its moment does not guarantee',
    statement:
      'A spoken line only states what is true every time its moment plays. A moment that fires for several values '
      + '(any Tavern tier from 2 to 5, any streak length, any round) gets lines that fit all of them, or one line '
      + 'per value wired to that value. It never has a line that names one specific value.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-28 (Tier up line)', quote: 'it shouldnt say "tier four" it should say  "Ooh, another tier unlocked. Better units ahead!"' },
      { kind: 'fix-pr', ref: 'fix/tier-up-line: packages/ui/src/announcer.ts (tierUp now plays tier-up-2), apps/web/public/announcer/tier-up-2.mp3 (new), tier-up-1.mp3 removed' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (players remain)', quote: 'lets do one line per count. 5/4/3 and then we can have some fun ones for the final 2 showdown' },
      { kind: 'fix-pr', ref: 'fix/players-remain-counts: packages/ui/src/announcer.ts (PLAYERS_REMAIN_TAKES keyed by the players left; TopFour only at exactly four)' },
    ],
    currentBehaviour:
      'Conforms for Tier up as of 2026-09-28: tier-up-1 ("Tier four. Better stock ahead.") played on every upgrade to '
      + 'tiers 2-5 and is retired for tier-up-2. PARTIAL as a general check: clips are audio, so the test pins the '
      + 'Tier up takes only. New lines are checked by hand in the tracker before they are generated. PlayersRemain '
      + 'FIXED 2026-11-15: its one line ("Only three remain.") played when five were left and then had nothing to '
      + 'say at three; each count now has its own takes, and TopFour ("Only four left") speaks only at exactly four, '
      + 'so a round that drops the table from five to three no longer says "four".',
    example: 'Upgrading to tier 3 plays "Ooh, another tier unlocked. Better units ahead!", never "Tier four".',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/announcer.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-TEXT-PATCHNOTES-01',
    title: 'The player-facing patch notes list each change exactly once: one block per date + label, newest first',
    statement:
      'PATCH_NOTES (the title screen Patch Notes) has at most one block per date and label, so at most one unlabeled '
      + 'block per date (a new change joins it, never a second block), and every change text appears once in the whole '
      + 'list. Blocks run newest first. A labeled block is its own patch headline and may share a date with others.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-29 (patch notes dedupe)', quote: 'Collapse it into ONE block per date, with each change appearing exactly once.' },
      { kind: 'fix-pr', ref: 'chore/patch-notes-dedupe-and-md-titles: packages/ui/src/patchNotes.ts (merge-conflict resolutions on 2026-09-28 left three 2026-09-28 blocks and 43 repeated changes)' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-09-29: 317 blocks with 623 changes (580 distinct) became 281 blocks with 581 changes, each once (the one new change is the Match details titles note).',
    example: 'Two branches both prepend a 2026-09-28 block and the merge keeps both: patchNotes.test.ts fails until they are one.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/patchNotes.test.ts'], lastVerifiedAt: '2026-09-29' },
  },
  {
    id: 'R-TEXT-PATCHNOTES-02',
    title: 'Each new patch note is its own file, merged into the list by date',
    statement:
      'A new player-facing patch note is one file in packages/ui/src/patch-notes/ (YYYY-MM-DD-slug.ts, default export '
      + 'patchNote({ date, category, text, details })). patchNotes.ts collects the files and puts each in the unlabeled '
      + 'block for its date, opening one if needed; the old list is a closed archive through 2026-12-04. The release '
      + 'notes (scripts/ship.mjs) read the same files, so the game and the release page never disagree.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-05 (patch notes split)', quote: 'Yea do that when the queue finishes' },
      { kind: 'fix-pr', ref: 'chore/patch-notes-per-file: every same-day pair of PRs conflicted on the top of patchNotes.ts, and each conflict cost a rebuild and another CI run' },
    ],
    currentBehaviour: 'Conforms, 2026-12-05: the three 2026-12-05 notes moved into files; the list the player sees is unchanged apart from their order within that day.',
    example: 'Two PRs on the same day each add a file in patch-notes/; both merge with no conflict and both notes show under that date.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/patchNotes.test.ts'], lastVerifiedAt: '2026-12-05' },
  },
  {
    id: 'R-TEXT-TARGETTRIBE-01',
    title: 'A card that can only target one tribe names that tribe in its text, live values included',
    statement:
      'When a card can only target minions of one tribe, its text names that tribe ("a friendly Dwarf", never "a '
      + 'friendly minion") on every surface and in every state: the printed text and every live rewrite of it that '
      + 'folds in a current number (Gold spent, spells cast, cards played, spell power), plain and golden alike.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (Baby Gastrid live text)', quote: 'this should say friendly Dwarf as it can only target dwarfs' },
      { kind: 'fix-pr', ref: 'fix/gastrid-dwarf-shout-prompt: packages/ui/src/cardText.ts perGoldSpentText (names def.targetTribe)' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-10-06: Baby Gastrid printed "a friendly Dwarf", but its live helper rewrote it to "a '
      + 'friendly minion" as soon as any Gold had been spent. The test sweeps every targetTribe card whose printed text '
      + 'names its tribe through several live states.',
    example: 'Baby Gastrid after spending 9 Gold: "Shout: give a friendly Dwarf +18 Health (+2 for each Gold spent this turn)."',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/targetTribeLiveText.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-TEXT-SHOUT-01',
    title: 'On-screen text calls the on-play trigger "Shout", never "Battlecry"',
    statement:
      'Every player-facing string in the game UI (prompts, labels, buttons, tooltips) names the on-play trigger '
      + '"Shout". "Battlecry" survives only in code identifiers and comments, never on screen.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06 (targeted Shout prompt)', quote: 'the screen when selecting a unit says battlecry, it should say shout' },
      { kind: 'fix-pr', ref: 'fix/gastrid-dwarf-shout-prompt: packages/ui/src/Recruit.tsx (.targetprompt)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-10-06: the targeted-Shout prompt reads "Choose a minion for X\'s Shout". Now subsumed by '
      + 'R-TEXT-KEYWORD-RETIRE-01, whose test scans both rendered JSX text runs and the Rules wiki prose for every '
      + 'retired keyword name.',
    example: 'Playing Baby Gastrid shows "Choose a minion for Baby Gastrid\'s Shout".',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/shoutTerminology.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-TEXT-KEYWORD-RETIRE-01',
    title: 'On-screen text uses the ASCENT keyword names, never the retired classic ones',
    statement:
      'Every player-facing string shows a keyword by its ASCENT name, never its retired classic name: '
      + 'Shout (not Battlecry), Echo (not Deathrattle), Ward (not Divine Shield), Flurry (not Windfury), '
      + 'Execute (not Venomous), Rise (not Reborn). Card and rune bodies are auto-renamed by terms.ts (renameTerms); '
      + 'this rule covers the surfaces that bypass it — hardcoded JSX (prompts/labels/tooltips) and the Rules wiki '
      + 'prose. Retired names survive only in code identifiers, comments, and the lower-case search aliases that let '
      + 'a player who types the classic word still find the right entry.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-06', quote: 'please scan for any outward facing instances of Battlecry and replace it with shout. same goes for Deathrattle to replace with Echo, Reborn to replace with Rise, Windfury to replace with Flurry, and Divine Shield to replace with Ward. Also Poison to replace with Execute' },
      { kind: 'fix-pr', ref: 'fix/retire-hearthstone-wiki-terms: packages/ui/src/rulesWiki/{keywords,kwCombat,kwTriggers}.ts (dropped the Hearthstone cross-references)' },
    ],
    currentBehaviour:
      'Conforms as of 2026-10-06. Card/rune text was already renamed at display time by terms.ts; the last visible '
      + 'leaks were the Rules wiki\'s "if you know Hearthstone, it\'s X" onboarding lines, now removed (the lower-case '
      + 'search aliases are kept). "Poison" is not a player-facing keyword — the classic name was Venomous (renamed to '
      + 'Execute); "poison" persists only as an internal event/effect id.',
    example: 'The Rules wiki entry for Ward reads "…and then the Ward breaks." with no mention of Divine Shield.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/shoutTerminology.test.ts'], lastVerifiedAt: '2026-10-06' },
  },
  {
    id: 'R-TEXT-PRINTED-01',
    title: 'Player-facing text never says "printed stats"; Rise reads "Returns once when destroyed with 1 health."',
    statement:
      'Rules text shown to players says what actually happens instead of the designer word "printed" for a body or '
      + 'its stats: "a fresh copy", "its original Attack". Plain uses of the verb ("a tribe printed on the card") are '
      + 'fine. The Rise definition reads exactly "Returns once when destroyed with 1 health." on the pill, the '
      + 'glossary and the Rules wiki. The behaviour is unchanged (R-RISE-01, R-RISE-04).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-08', quote: "find any place the game says 'printed stats' and fix the wording. make rise say 'Returns once when destroyed with 1 health.'" },
      { kind: 'fix-pr', ref: 'fix/printed-stats-wording: packages/ui/src/keywordGlossary.ts, packages/ui/src/rulesWiki/{kwCombat,glossaryMore}.ts' },
    ],
    currentBehaviour:
      'Conforms as of 2026-10-08: the Rise glossary def, five Rise wiki answers and the plain-copy answer were reworded. '
      + 'The test sweeps every glossary def, wiki entry, card and rune text for the jargon.',
    example: 'Hovering the Rise pill shows "Returns once when destroyed with 1 health."',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/plainRulesWording.test.ts'], lastVerifiedAt: '2026-10-08' },
  },
  {
    id: 'R-TEXT-STEWARD-01',
    title: 'Steward of Spells prints "End of Turn: Get a copy of the last spell cast. (X)", X = the spell it would copy now',
    statement:
      'Steward of Spells reads "End of Turn: Get a copy of the last spell cast." (golden: "Get 2 copies") on every '
      + 'surface, and whenever a spell has been cast this run it appends " (X)", X being the name of the run lastSpellCastId '
      + 'spell: the exact field spellCopyRecent copies (run-lifetime, any real cast, never a Gift or a '
      + 'Ruby). Before any cast, and on static surfaces with no run state, the base text shows with no parentheses. '
      + 'The suffix renders on the shop chain (liveCardText) and the combat chain (Unit), player and foe side.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-09', quote: "steward of spells text always needs to say 'End of Turn: Get a copy of the last spell cast. (X)' with X being the last spell cast" },
      { kind: 'fix-pr', ref: 'fix/steward-of-spells-text: packages/ui/src/cardText.ts (stewardText), packages/content/src/cards/set1/neutral.ts' },
    ],
    currentBehaviour:
      'Conforms as of 2026-10-09: stewardText appends " ({{name}})" to the printed rule; the name is highlighted green '
      + 'like every live value.',
    example: 'After casting Growth, Steward of Spells reads "End of Turn: Get a copy of the last spell cast. (Growth)".',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/stewardLiveText.test.tsx'], lastVerifiedAt: '2026-10-09' },
  },
  {
    id: 'R-LOAN-01',
    title: 'A card on loan is visibly marked "On Loan" while it waits in hand',
    statement:
      'A hand card that is destroyed when played this turn (a Funeral on Loan pick) is always told apart from a card '
      + 'that would stay: it shows the words "On Loan" above the card and smoke lying over it, both in hand and '
      + 'while it is dragged. The marker goes away when the loan ends (the next turn) and is never worn by the body on the board.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-13 (Funeral on Loan marker)', quote: 'right now theres no visual distinction between a card granted by funeral on loan and other cards, so players may accidentally play it and destroy it (how the spell works). can we add some light smoke that emits from the card and have text above the card say "On Loan"?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-13 (Funeral on Loan marker, the look)', quote: 'ok i made an effect and saved it in the fx workbench called: funeral-on-loan [...] do not apply the css except for the on loan text. but remove the pill around the text and instead use a dark drop shadow' },
      { kind: 'code', ref: 'packages/ui/src/instView.ts (onLoanKey), packages/ui/src/Card.tsx (OnLoanMark), packages/ui/src/useOnLoanFx.ts, packages/ui/src/fx/defs/funeral-on-loan.json' },
    ],
    currentBehaviour:
      'Conforms as of 2026-10-13: instView sets onLoanKey from the borrowed flag of a hand card (never on a board body); '
      + 'Card prints the words (plain text, dark drop shadow) and stamps the data-on-loan hook; useOnLoanFx loops the '
      + 'owner-authored funeral-on-loan effect on that hook, at most 1 at once, torn down in combat and under any overlay. '
      + 'Since 2026-12-28 the smoke lies over the card and goes with it while it is dragged (it used to hide).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/onLoanMark.test.tsx'], lastVerifiedAt: '2026-10-13' },
  },
  {
    id: 'R-TEXT-SURFACES-01',
    title: 'A card prints the same live text on every surface: Shop row, spell slot, hand, Discover, hover preview, cast preview',
    statement:
      'Wherever a card can be read during a run (a Shop offer, the Shop spell slot, the hand, a Discover option, the '
      + 'hover preview of a card that references it, a cast preview or a card flying to hand), its printed numbers fold the '
      + 'same live run state and read the same. Every surface builds its live inputs through one builder '
      + '(`liveOptsFromRun`, plus `shopOfferOpts` for a Shop offer and `handLiveOf` for the hand) and prints through '
      + '`liveCardText`; no surface keeps its own partial list of inputs. The Compendium outside a run prints the base text.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-14 (Lantern Light in the Shop)', quote: "also lantern light doesnt show updated spell power related affects if it's in shop, only in hand. make sure we fix all of this" },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx liveOptsFromRun / shopOfferOpts / handLiveOf / handCardView / discoverCardText / tokenRefView (live) + shopView (spells through liveCardText); packages/ui/src/instView.ts (growthBonus)' },
    ],
    contentIds: ['lanternlight', 'growth', 'starcrash', 'sp_gamble'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-14. The Shop spell slot built its own opts and dropped the Tavern Tier (Lantern Light read '
      + '"+1/+1 for each Tavern Tier" there and its live total in hand), the Shop spell branch built its own extras (no '
      + 'Falling Embers on Star Crash, no Gambling note), the hover preview passed a partial subset, the Shop row '
      + 'dropped the rune rule notes and the run-wide Gold spent, and the hand dropped Living Growth on a Growth.',
    example: 'At Tavern Tier 4 with +2/+3 spell power, Lantern Light reads "Give a minion +6/+7." in the Shop spell slot, the Shop row, hand and Discover.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/liveTextAudit.test.ts', 'packages/ui/src/shopSpellLiveText.test.ts'], lastVerifiedAt: '2026-10-14' },
  },
  {
    id: 'R-BADGE-FIT-01',
    title: 'A stat badge with a big number looks like every other badge: the number fits inside it on every surface',
    statement:
      'An Attack or Health badge stays readable and inside its own spot whatever the number. A printed value of four or '
      + 'more characters (1000, 10000, 104k, 103.7k, 1.2m) steps its font down so it sits about as wide as a three-digit '
      + 'number, never below a readable size. Up to three characters keeps the authored size. The badge itself (the '
      + 'milestone frame, its glow and the number) is NOT scaled by the card: it keeps its authored size on every surface, '
      + 'so the Shop, board, combat, hand and Discover badges look exactly as they did before the fix, and the Career and '
      + 'Recent Games strips stay readable.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-16 (screenshot: a WIN 12-2 final-board strip, a 104k / 209k minion)', quote: "the badges got messed up for some reason when they go into the 1000's, please fix" },
      { kind: 'fix-pr', ref: 'fix/big-stat-badges: packages/ui/src/formatStat.ts (statFit), packages/ui/src/Card.tsx (data-fit), packages/ui/src/styles.css (--sv-fit, --ms-k, --ccw-board)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-16 (after #2119, Career + Recent Games screenshots)', quote: '2119 seemed to break the badges' },
      { kind: 'fix-pr', ref: 'fix/badge-regression-2119: packages/ui/src/styles.css (drops --ms-k / --ccw-board; gentler --sv-fit)' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-10-16 (twice). #2119 fixed the overflow by stepping long numbers down AND by scaling the whole '
      + 'badge with the card (--ccw / --ccw-board). The card scaling shrank the Career / Recent Games numbers to 8-10px and '
      + '"103.7k" to a smudge (owner: "2119 seemed to break the badges"). fix/badge-regression-2119 removed the card scaling '
      + '(the badge is back to its authored px everywhere) and made the steps gentler: 4 / 5 / 6 / 7+ glyphs = 0.8 / 0.7 / '
      + '0.66 / 0.58 of the authored size, so a six-glyph number is at least 13px on the 0.78-scaled Recent Games tile.',
    example: 'A minion at 104000 / 209000 on a Recent Games final board shows "104k" and "209k" in two readable crystal badges, the same size as on the board.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/bigStatBadge.test.tsx'], lastVerifiedAt: '2026-10-16' },
  },
  {
    id: 'R-TITLE-CONTINUE-01',
    title: 'The title screen Continue button shows its round line in full, under the label',
    statement:
      'When a run is saved, the gold Continue button on the title screen shows the round line of the saved run (the note) '
      + 'in full and readable. The note sits on its own line UNDER the CONTINUE label, small and muted on the gold, and '
      + 'wraps rather than clips. The button keeps its seat in the menu column, and the trash (discard run) button stays '
      + 'beside it, aligned to the right edge of the column.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-18 (screenshot: the gold Continue plaque, the note clipped to "Ra")', quote: 'continue text is cut off' },
      { kind: 'fix-pr', ref: 'fix/title-continue-clip: packages/ui/src/Title.tsx (.mbstack), packages/ui/src/styles.css (.titlenav .continuerow .menubtn.active)' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-10-18. UI pass 2 (#2133) raised the gold CTA label to 34px, so CONTINUE plus a right-aligned '
      + 'note no longer fit the row (the menu column minus the trash button) and the overflow: hidden on the plaque clipped the '
      + 'note. The label and note now stack in `.mbstack`; the Continue label steps down to 30px so it fits the narrower seat.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/titleContinue.test.tsx'], lastVerifiedAt: '2026-10-18' },
  },
  {
    id: 'R-TEXT-SELL-CAPS-01',
    title: 'Sell is a keyword: every printed use of the sell verb is bold and capitalised',
    statement:
      'Wherever printed game text means the SELL action or trigger (cards plain and Gilded in every set and the archive, '
      + 'runes, Equipment, hero powers, Ancient pairing lines), the verb prints as the keyword form: **Sell**, **Sells** or '
      + '**Selling**, or the "**Sell:**" trigger lead (R-TEXT-09). Text only: no effect, trigger or parameter changes. '
      + 'The price sense is capitalised too ("Cards **Sell** for +1 Gold"): owner 2026-10-21, KEEP. Since 2026-10-21 the '
      + 'hover pill raises on EVERY capitalised Sell / Sells / Selling (R-TEXT-09), with one definition covering both '
      + 'meanings: "Return a minion to the Shop for Gold. "Sell:" effects trigger when this minion is sold." Lower-case '
      + '"sell", "sell value" (a noun), "sold" and "sales" are not the keyword and stay as they are.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-10-21 (Set 3 Sell Dwarves PR)', quote: "capitalized, it's a keyword" },
      { kind: 'owner-chat', ref: 'Owner 2026-10-21 (Sell capitalised mid-sentence when describing a price, e.g. "Cards Sell for +1 Gold")', quote: 'KEEP' },
      { kind: 'code', ref: 'packages/content/src (cards, runes, equipment); packages/sim/src/heroes.ts; packages/sim/src/ancients.ts; packages/ui/src/cardText.ts (Smokey Joe live text); packages/ui/src/questText.ts' },
    ],
    contentIds: ['dw3_shiftbroker', 'dw3_hankpepe', 'dm_behemoth', 'rune_baller', 'rune_sellers_market'],
    currentBehaviour: 'Conforms (swept 2026-10-21).',
    example: 'Seller\'s Market reads "Whenever you **Sell** a minion, give your minions +6/+8."; Quick Sale reads "The next minion you **Sell** this turn **Sells** for 2 additional Gold."',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/sellKeywordText.test.ts', 'packages/ui/src/detectCardKeywords.test.ts'], lastVerifiedAt: '2026-10-21' },
  },
  {
    id: 'R-TEXT-BOTH-MARKER-01',
    title: 'A (Both) Choose One wears one clean marker: a glow on its own silhouette, on every card that qualifies',
    statement:
      'A card whose Choose One will resolve as BOTH options (`chooseBothActive`) shows its "(Both)" label in its tribe '
      + 'colour and a glow that traces its OWN silhouette (the plate in hand, Discover and Inspect, the frame in the Shop) '
      + 'in the same colour. The glow converges onto the card once when it appears, then breathes on opacity only. Every '
      + 'qualifying card is marked, with no cap; a card that does not qualify (or has already chosen) is never marked; '
      + 'nothing else draws a second marker on top. With reduced motion the glow simply holds.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-22', quote: "remake the 'both choose one effects active' effect? it's really sloppy right now" },
      { kind: 'fix-pr', ref: 'fx/choose-both-remake: packages/ui/src/Card.tsx (bothGlow / bothFrameGlow), packages/ui/src/styles.css "(BOTH) MARKER"; useChooseBothFx.ts removed' },
    ],
    contentIds: ['facetwright', 'k_veinbreaker'],
    currentBehaviour:
      'Conforms, FIXED 2026-10-22. The old marker was a looping Pixi ring (`choose-one-both`, about 215 blurred '
      + 'teal and magenta particles per card on a 230 px circle) that spilled over neighbouring hand cards and the Shop '
      + 'felt, clashed with the tribe-coloured label, and was capped at four loops, so a fifth qualifying card (three '
      + 'Facetwrights in hand plus two Veinbreakers in the Shop) carried no marker at all.',
    example: 'With the Rune of Facetwright, every Facetwright in hand glows in Kobold red along its plate, and a Veinbreaker offered under the Rune of the Unbroken Vein glows along its Shop frame.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/chooseOneBoth.test.tsx'], lastVerifiedAt: '2026-10-22' },
  },
  {
    id: 'R-TARGET-PROMPT-01',
    title: 'The targeting pill says what the pick will do, at its live value',
    statement:
      'While you aim a Shout, a Choose One branch or a two-step spell, the pill over the board reads "Select a <target> '
      + 'to <what it does>" with the number the effect will actually land right now (golden, spell power, Gold spent, '
      + 'per-play steps and rune changes folded in, the same value the card prints). The target names the filter: a '
      + 'tribe ("Dwarf"), "friendly minion", "minion" for a card that can also hit the Shop, "minion with End of Turn". '
      + 'The phrase is built from the effect data (a table keyed by effect factory), never per card; an effect the '
      + 'table cannot phrase falls back to "Select a <target> for <Card>\'s Shout". Numbers wear the Attack and Health '
      + 'colours, keywords the gold accent, on the navy plate of the lobby rail.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-01 (screenshot of "Choose a minion for Crest of the Climb\'s Shout")', quote: 'make this show what the buff is going to do' },
      { kind: 'code', ref: 'packages/ui/src/targetPrompt.ts (TARGET_VERBS, targetPromptFor); packages/ui/src/Recruit.tsx (.targetprompt); packages/ui/src/styles.css' },
    ],
    contentIds: ['dw_dorrin', 'crestclimb', 'beetle', 'd2_humphry', 'emissary'],
    currentBehaviour: 'Conforms, built 2026-11-01. The pill used to read "Choose a minion for <Card>\'s Shout", naming the card but not the effect (and calling a Crest of the Climb spell a Shout).',
    example: 'Baby Gastrid played after spending 9 Gold: "Select a Dwarf to grant +18 Health". Crest of the Climb, Health branch, under +1 Health spell power: "Select a minion to grant +5 Health".',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/targetPrompt.test.ts'], lastVerifiedAt: '2026-11-01' },
  },
  {
    id: 'R-TEXT-SPELL-BUFF-BLUE-01',
    title: 'A spell prints its stat buffs in the Shop Spell blue',
    statement:
      'On every spell card, a stat buff in its text (+3/+4, +2 Attack, +1 Health, minus values too; printed bold or as a '
      + 'live current value such as Lantern Light\x27s per-Tier total) wears the '
      + 'same light blue as the "Shop Spell" kind line under the text, with a very slight glow. Every other bold word on a '
      + 'spell (Gold, damage, Rubies, tiers, tribe names, keywords) is a darker blue (#0B7AEE) with no glow and a 1.5px '
      + 'black outline; the buffs have no outline, only the glow. Minion cards keep the tribe colour.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-05 (screenshot of Blessing)', quote: 'can we make all spell buff number text the same light blue color we use for the "Shop Spell" text below?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'and add a very slight glow?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05 (screenshot of Summon Stone, Tier 1)', quote: 'make any non spell buff keywords a dark blue, no glow' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'put a 1px stroke around the edges. black' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'lets increase the stroke to 1.5px' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'can we try the same light blue instead of dark blue for the keywords?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05 (screenshot of Lantern Light, +1/+1 in green)', quote: 'why is lantern lights text green? didnt i say all shop spell numbers shoud be light blue with glow?' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'meh, lets darken the keywords again. use: 0136F4' },
      { kind: 'owner-chat', ref: 'Owner, 2026-11-05', quote: 'too dark. 0B7AEE. also did you put a black stroke around the shop spell number buffs? i dont want that. just the glow' },
      { kind: 'fix-pr', ref: 'fix/spell-buff-number-blue: packages/ui/src/Card.tsx (descBuff in rulesHtml), packages/ui/src/styles.css (.spellcard .desc b.buffnum)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-05 (fix/spell-buff-number-blue). Before, a spell bold buff took its tribe colour, grey on the Neutral spells.',
    example: 'Blessing: "Give a minion +3/+4 twice." with +3/+4 in light blue, softly glowing.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/spellBuffNumber.test.ts'], lastVerifiedAt: '2026-11-05' },
  },
  {
    id: 'R-MEDAL-EXECUTE-GIVEN-01',
    title: 'A minion that is given Execute wears the red Execute dagger on its medallion',
    statement:
      'A minion that is GIVEN Execute (the keyword is on that body, not printed on its card) shows the red Execute '
      + 'dagger on its medallion for as long as it keeps Execute, in place of whatever badge it had, in the Shop and in '
      + 'combat. When the Execute arrives on a travelling effect, the dagger appears as the effect lands, with the aura. '
      + 'A card that prints Execute keeps the ordinary medallion precedence.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-12, with a screenshot of a Beast given Execute still showing its Echo skull', quote: 'when applying execute to something, its icon should get the red dagger icon of execute over it' },
      { kind: 'code', ref: 'fx/execute-given: packages/ui/src/mechIcon.ts (the given-Execute branch of resolveMech); packages/ui/src/Card.tsx (the gem waits on the Execute hold)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-12 (fx/execute-given). Before, a given Execute changed only the aura and the body kept its printed '
      + 'badge. It also outranks the Watcher eye (an inference from the owner wording, not ruled on separately). An Epic '
      + 'unit shows no mechanic gem at all, so it shows no dagger. The wait for a travelling effect is not under test.',
    example: 'A Beast with an Echo skull that Raven gives Execute shows the red dagger instead of the skull.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/mechIcon.test.ts'], lastVerifiedAt: '2026-11-12' },
  },
  {
    id: 'R-TEXT-GRANTED-ECHO-01',
    title: 'A minion given a summon Echo prints it and wears the Echo medallion',
    statement:
      'A minion carrying a GRAFTED summon Echo (a Runic Beetle\'s "Echo: summon a T-Rex Baby with Taunt", any Shop or rune '
      + '`deathrattleSummon` graft, a copied summon Echo) prints it as a blue note after its own text: "Echo: Summon a T-Rex '
      + 'Baby with Taunt." A Gilded graft names the Gilded token, identical Echoes fold into one note with "(x2)", and '
      + 'different ones each print. The grafted Echo also takes the medallion over the printed badge, for as long as the '
      + 'body carries it, except that a Watcher keeps its eye (R-MEDAL-EYE-01) and a given Execute keeps its dagger '
      + '(R-MEDAL-EXECUTE-GIVEN-01). An Echo-stripped copy shows neither. It holds in the Shop, board, hand, combat and '
      + 'Versus inspect. A Seed stack keeps its own note and the ordinary medallion precedence (R-MEDAL-GRANTED-01).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-01, with a screenshot of a Sea Urchin a Runic Beetle had given the Echo', quote: 'this sea urchin has the echo summon a baby t rex from beetle - it needs this shown, like its mechanic icon should be echo here and should show it in text' },
      { kind: 'fix-pr', ref: 'fix/granted-echo-shown: packages/ui/src/cardText.ts (grantedEchoSummonNote), instView.ts + Unit.tsx (both text chains), grantedTriggers.ts + mechIcon.ts (the graft mark and the gem), core MinionSnapshot.grantedEchoSummons + grantedEchoSummonOf' },
    ],
    contentIds: ['beetle', 'seaurchin', 'b2_trexbaby'],
    currentBehaviour:
      'Conforms from 2026-12-01 (fix/granted-echo-shown). Before, a Sea Urchin given the Echo kept its Shout medallion and '
      + 'printed only its own text. The note names the token only, not its stats. Any grafted Echo now takes the gem over a '
      + 'printed badge (other grafts such as a Rally keep the ordinary precedence). A graft made DURING a fight still does '
      + 'not change that fight\'s card (the R-MEDAL-GRANTED-01 gap).',
    example: 'Sea Urchin given the Beetle Echo reads "Shout: Discover a Beast. Echo: Summon a T-Rex Baby with Taunt." and shows the Echo skull.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/grantedEchoText.test.tsx'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-TEXT-PROPER-NAME-01',
    title: 'The keyword rename never rewrites a card, rune, quest or Equipment name',
    statement:
      'The display rename (Golden to Gilded, Battlecry to Shout, and the rest in terms.ts) changes only the mechanic '
      + 'word. A card, rune, quest or Equipment whose NAME contains one of those words keeps its name exactly as named '
      + 'wherever text mentions it, plurals included: "replace a minion in your Shop with a Golden Monkey", never '
      + '"Gilded Monkey". The mechanic word in the same sentence still renames.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-13', quote: 'Golden Monkey renders in game as "...with a Gilded Monkey"' },
      { kind: 'fix-pr', ref: 'fix/golden-monkey-name: packages/ui/src/terms.ts (PROTECTED_NAMES, derived from the content indices, masked before the rename)' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-13 (fix/golden-monkey-name). Before, every "Golden" became "Gilded", so the Golden Monkey '
      + 'rune, Indy and any text naming Golden Ruby, Golden Touch, Golden Ale, Golden Splinter, Golden Handshake or The '
      + 'Golden Ledger named a card that does not exist.',
    example: 'Golden Monkey rune: "Every 5 Refreshes, replace a minion in your Shop with a Golden Monkey."',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/terms.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-TEXT-ANNOUNCER-02',
    title: 'The announcer never gives away a fight before it has played',
    statement:
      'Nothing the announcer says before or during a fight may be chosen from that fight\'s win odds or its result. '
      + 'A start-of-combat line is never outcome focused: it '
      + 'may only speak to what the player already knows (their Resolve, their streak, '
      + 'who they face, the round). The odds and the result are only spoken to once the verdict has landed.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (announcer adjustments)', quote: 'there are certain voicelines that occur at the start of combat that essentially tell you the outcome before the fight happens. we cant have that. its not good design.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (announcer adjustments, timing)', quote: 'if these are removed then i think we are good. start of combat should go from 1.6 to 3 seconds and should never be outcome focused' },
      { kind: 'fix-pr', ref: 'fix/announcer-no-prefight-odds: packages/ui/src/announcer.ts (the UnderdogOdds / HeavyFavourite moments removed; ANNOUNCER_FACE_OMEN_DELAY_MS 1600 -> 3000), their clips removed from apps/web/public/announcer and every pack' },
    ],
    currentBehaviour:
      'Conforms as of 2026-11-15: the UnderdogOdds ("The odds are against you.", under 20% to win) and HeavyFavourite '
      + '("This should be comfortable.", over 90%) moments spoke 1.6 s into a fight from the pre-fight odds probe and '
      + 'are removed. The odds are now read in one place, the verdict (the won / lost against the odds lines). PARTIAL '
      + 'as a wording check: clips are audio, so the test pins which data a line may read, not what a clip says.',
    example: 'Entering a fight you are 5% to win, the announcer says nothing about your chances; if you win it, the verdict line may.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/announcer.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-TEXT-ANNOUNCER-03',
    title: 'The announcer never uses strong profanity, and a take cut for its language stays cut',
    statement:
      'No announcer line, in the default voice or any announcer pack, contains strong profanity. Which milder or '
      + 'out-of-place lines go is picked by the owner, line by line. A take cut for its language is deleted from every '
      + 'voice and never listed again.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (announcer adjustments)', quote: 'we need to remove all of the questionable voicelines' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (announcer adjustments)', quote: 'there are ones that curse or use very odd language' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-15 (announcer adjustments, the pick)', quote: 'bollocks can stay. choose violence can stay. thank aeon can stay. the beast and dwarf can stay the drinking ones can stay. game start 7 can stay' },
      { kind: 'fix-pr', ref: 'fix/announcer-no-prefight-odds: packages/ui/src/announcer.ts (ANNOUNCER_CUT_TAKES; 15 takes removed from gameStart, timeRunningOut, castAle, enteringCombat and knockout), their clips removed from apps/web/public/announcer and every pack' },
    ],
    currentBehaviour:
      'Conforms as of 2026-11-15: 15 takes cut after transcribing the 125 clips that had no written text. 10 swear '
      + '(5 game-start, 4 time-running-out, 1 cast-ale); 5 are out-of-place ones the owner picked (1 game-start, '
      + '2 time-running-out, entering-combat-4, knockout-4). The owner kept time-running-out-20 ("Bollocks") and the '
      + 'drinking, Choose violence and beard-hair lines. PARTIAL as a general check: clips are audio, so the test pins '
      + 'that a cut take stays cut in every voice; it cannot hear a new clip. New lines are read in the tracker before '
      + 'they are generated.',
    example: 'The shop-clock warning never says a swear word; the four takes that did are gone from all four voices.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/announcer.test.ts'], lastVerifiedAt: '2026-11-15' },
  },
  {
    id: 'R-DISCOVER-PREVIEW-01',
    title: 'A Discover option shows every grant its pick will get (keywords, Gilded, stats)',
    statement:
      'Every option of an open Discover is drawn as the card the pick will put in your hand: any grant that changes a '
      + 'Discovered card at pick time (a keyword, Gilded, set stats, the creation auras) is already on the offered card. '
      + 'One pick body builds both (the pick and the preview), and any random part is rolled when the offer opens, so '
      + 'what you see is what you get. A granted keyword with no mark on the card body (Critical Strike, Engraved) ends '
      + 'its text, like a granted Rise.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-16 (Keshi x War report)', quote: 'if there are other effects like this that trigger for a discover etc, it should SHOW on the discovered cards etc' },
      { kind: 'fix-pr', ref: 'fix/discover-grant-preview: packages/sim/src/discoverPick.ts buildDiscoverPick / discoverOfferCard; packages/ui/src/Recruit.tsx DiscoverOverlay; packages/ui/src/cardText.ts withGrantedKeywords' },
    ],
    currentBehaviour:
      'Conforms as of 2026-11-16 for: Keshi x War (Crown keyword), a Gilded Discover (golden Salvatore McKlusky), Rising '
      + 'Echoes / Grave Invitation / quest reward keywords, Rune of the Second Path set stats, Quillen x Death (Echo '
      + 'picks Gilded), Disco Dan x Death (Rise), Underdweller Soulkeeper (Death Rise, War grave stats), Albus x Death '
      + '(Empowerment Rise), and the creation auras. Not shown on the card (not a card change): hand locks, Funeral on '
      + "Loan's borrowed mark, Astral Draft's extra cast, Albus x Fortune's 0 Gold (shown on the Shop offer it becomes).",
    example: 'A golden Salvatore McKlusky opens a Discover: every option is drawn Gilded at golden stats, and the one you take arrives exactly so.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/discoverPreview.test.ts', 'packages/ui/src/discoverPreviewText.test.ts'], lastVerifiedAt: '2026-11-16' },
  },
  {
    id: 'R-TEXT-RECRUIT-PHASE-01',
    title: 'Text that means the shopping part of the turn says "Shop phase"; "the Shop" means only the offer row',
    statement:
      'Player-facing text names the part of the turn where you buy, sell and play cards "the Shop phase" (for example '
      + '"in the Shop phase", "in the Shop phase and in combat"), never "the Recruit phase". "The Shop" on its own means only the row of offers you buy from '
      + '(minions in the Shop, the right-most Shop minion, steal from the Shop, upgrade your Shop). Text changes only: no '
      + 'mechanic moves with the wording.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-17 (Fortune tweaks)', quote: "anything that says 'in the shop' but means 'in the recruit phase' should have that text change to be corrected" },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21 (renames the phase, superseding "Recruit phase")', quote: 'reword "recruit phase" to "shop phase" in our minions/runes/etc' },
      { kind: 'code', ref: 'packages/content/src/runes.ts (Last Rites, Crowded Crypt, Gravedigger, Open Grave); packages/content/src/cards/set1 (Pack Leader, Archmagus Guel); packages/ui/src/cardText.ts; packages/ui/src/questText.ts; packages/ui/src/keywordGlossary.ts; packages/sim/src/ancients.ts (Soren, Auctioneer)' },
    ],
    currentBehaviour: 'Conforms from 2026-11-17, with the new name since 2026-12-21, for cards, runes, quests, hero powers, Ancient pairings, the keyword glossary and the tutorial. The rules wiki FAQ (packages/ui/src/rulesWiki) still says "the shop" for the phase in its prose.',
    example: 'Crowded Crypt: "Overflow: give your minions +1/+1 permanently. Triggers twice in the Shop phase." Contract Butcher keeps "Shout: give minions in the Shop +2/+2".',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/recruitPhaseWording.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-IMPROVE-LIVE-TEXT-01',
    title: 'A summon buff that improves itself prints its current grant in combat, on the beat, on both sides',
    statement:
      'Beardsley and Vicious count every Beast they buff, and each count makes the next grant bigger. In combat the '
      + 'count is logged on the beat it happens, so the number printed on the card is always the grant the next Beast '
      + 'will get, for your side and the opponent’s. The number on the last beat is exactly what the board card '
      + 'keeps after the fight, so nothing jumps at settle. With Rune of the Zoo the printed grant also carries the '
      + 'next summon’s multiplier. Beardsley gives +2/+1 and improves by +2/+1 for every Beast (owner balance '
      + '2026-11-18, was +1/+1); Gilded doubles the grant and the step (+4/+2, improving +4/+2).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-11-18, Beardsley', quote: 'beardsley’s text isnt updating live in combat, and should improve by +2/+1 not +1/+1' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts onSummonTribeBuffFlat (improve event, improveHealth); packages/sim/src/recruit.ts onSummonTribeBuffFlat; packages/ui/src/cardText.ts summonEscalatingText; packages/ui/src/useCombatReplay.ts (improve fold)' },
    ],
    cardText: 'When you summon a **Beast**, give it **+2/+1** and improve this.',
    contentIds: ['b2_beardsley', 'b2_florida'],
    currentBehaviour:
      'Conforms, FIXED 2026-11-18: the combat effect counted each Beast on the body but never logged an improve event, '
      + 'so the replay kept the count the fight started with and the text only caught up at settle.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/beardsleyLiveCombatText.test.ts'], lastVerifiedAt: '2026-11-18' },
  },
  // ── The Quest tally (owner, session of 2026-11-29 and 2026-11-30) ──
  {
    id: "R-MINIONQUEST-TALLY-01",
    title: "A Quest minion's count shows on its tally under the card, never in the card text",
    statement: "A Quest minion on your board shows its count under the card as current / goal, on the same counter Avenge and the other meters use, starting at 0. In a fight it moves on each count. A copy that does not track wears none: a card in hand or in the Shop, a summoned or Risen copy, a body that died. A paid Quest wears none. The card text prints no (n/N) counter on any surface: the tally is the only place the count shows. The text still names the type a \"minions of its type\" Quest rolled, and once paid the Quest part reads \"Quest: complete.\". This is the owner's explicit exception to the CLAUDE.md rule that card text shows the current value: for a Quest minion, the tally is the current-value display.",
    domain: "text",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30", quote: "quest minions need their tallies below them like avenge and other counters. we need a quest complete animation, and we need an evolve animation." },
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-30", quote: "quest minions dont need to show the x/y in the body since they will have a tracker at the bottom" },
      { kind: "code", ref: "packages/ui/src/cardText.ts stepProgress, minionQuestText (no counter in the text); packages/ui/src/instView.ts; packages/ui/src/Unit.tsx; packages/ui/src/styles.css .stepcounter.questdone" },
    ],
    currentBehaviour: "Built 2026-11-29 and 2026-11-30 (Cascades, not live). The text counter was removed 2026-11-30. Known gap: the tally draws only on the Shop board and on a tracking combat body, so a copy that carries progress off the board (a Gilded copy made by a triple, which goes to hand with the highest progress of its three) shows its count nowhere until it is played.",
    enforcement: { kind: "scenario", refs: ["packages/ui/src/questTally.test.tsx", "packages/ui/src/minionQuestText.test.tsx", "packages/ui/src/cascadesBeastsText.test.ts", "packages/ui/src/cascadesDemonsDragons.test.ts"], lastVerifiedAt: "2026-11-30" },
  },
  {
    id: "R-MINIONQUEST-TALLY-02",
    title: "A Quest tally moves the moment it counts: on its End of Turn beat, and on the end screen's final board",
    statement: "A Quest minion's tally shows the count it has right now on every surface that draws the board. At End of Turn each count lands on the beat of the trigger that made it (a buff, a Shout, a Rally, a Ruby, a Consume), not when End of Turn finishes; a Quest that End of Turn fills reads full on that beat, and its evolve plays after the last End of Turn beat, before the fight. The end screen's final board wears the same tally the Shop board did. A card in hand still wears none (R-MINIONQUEST-TALLY-01).",
    domain: "text",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-03", quote: "I'm pretty sure some of our cascades evolve minions also aren't tracking data in real time and we definitely need them to. That is our standard is real time updating." },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts (MINION_QUEST_COUNTER, logMinionQuestTick); packages/ui/src/choreographer/questTally.ts; packages/ui/src/Recruit.tsx (eotQuestTally); packages/ui/src/instView.ts liveBoardView(onBoard); packages/ui/src/EndScreen.tsx" },
    ],
    currentBehaviour: "Conforms, FIXED 2026-12-03: a Quest count logged nothing for the End of Turn presentation, so the tally sat on its old number through every End of Turn beat and jumped at the commit; and the end screen dropped every step counter. Builder reading the owner has not confirmed: the End of Turn evolve still plays after the last End of Turn beat (the approved Quest animation), not inside the beat that filled it. Cascades only (Set 5, not live).",
    example: "Young Thane is at 4 of 15 with Kringle and two cards played: End of Turn buffs it three times, on three beats, and its tally reads 5, then 6, then 7.",
    contentIds: ["dw_youngthane", "d2_towncrier", "dw_vaultguard"],
    enforcement: { kind: "scenario", refs: ["packages/ui/src/choreographer/questTallyEot.test.ts", "packages/ui/src/questTallyEndScreen.test.ts"], lastVerifiedAt: "2026-12-03" },
  },
  {
    id: "R-MINIONQUEST-TALLY-03",
    title: "A Quest count made by the player's own action shows from the new state; it logs a beat consequence only inside a trigger",
    statement: "A Quest minion's count logs a counterChanged consequence only while a trigger scope is open (End of Turn, a Shout, a Rally, any fired effect), where it rides that trigger's beat (R-MINIONQUEST-TALLY-02). A count made by the player's own action (selling, playing, spending Gold) or by the settle after a fight has no trigger above it: nothing is logged, and the tally shows the new number from the committed state at once. No consequence is ever emitted outside a trigger scope.",
    domain: "text",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-03", quote: "That is our standard is real time updating." },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts logMinionQuestTick; packages/core/src/presentation/collector.ts inScope; packages/sim/src/docbot/beatConservation.ts (orphans)" },
    ],
    currentBehaviour: "Conforms, FIXED 2026-12-14 (feat/cascades-live). Before, a sale, a play, Gold spent or a fight's settle that counted toward a Quest logged the consequence with no trigger open: an orphan with no beat as its source. Nothing read it (the screen reads these only at End of Turn), so players saw no wrong number; the beat conservation sweep refused it the day Cascades became the default set of the sweep (69 findings across two policies).",
    example: "Sell a minion with a 'Sell 5 minions' Quest minion on the board: its tally reads one higher at once, and the sale's presentation batch carries no counterChanged.",
    enforcement: { kind: "scenario", refs: ["packages/sim/src/docbot/beatConservation.test.ts"], lastVerifiedAt: "2026-12-14" },
  },
  {
    id: 'R-TITLE-NO-INHERITED-SHADOW-01',
    title: 'A title badge never inherits a text-shadow from the line it sits on',
    statement:
      'A player title reads the same on every surface. Its text never picks up a text-shadow from the surrounding name '
      + '(the leaderboard rows give names one), because a gradient-painted title draws transparent letters and an inherited '
      + 'shadow shows through them as a dark smear.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02', quote: 'can you fix the titles here for the leaderboard? they are messed up for non podiums' },
      { kind: 'code', ref: 'packages/ui/src/styles.css (.titlebadge .tb-text { text-shadow: none })' },
    ],
    currentBehaviour: 'Conforms since 2026-12-02 (fix/leaderboard-title-shadow). Before, styled titles in leaderboard rows 4 and down read dark and muddy.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/titles/titleNoInheritedShadow.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  // ── Turn countdowns draw as pips (owner, session of 2026-12-03) ──
  {
    id: 'R-TEXT-TURN-PIPS-01',
    title: 'A turn countdown is pips that fill (a hero power) or one gem that lights (a minion), from the engine\'s countdown',
    statement:
      'Every badge that counts turns until something fires or opens draws as pips, never as "2t" or "now" text. A hero '
      + 'power (and a granted rune, the rune rack\'s turn cadences, a quest\'s repeat) shows one pip per WAITING turn: every '
      + 'pip empty on the first turn of the wait, one more lit each turn, and on the turn it fires every pip lit and the row '
      + 'pulsing gold. So a 3-turn power reads empty, then 1 of 2 ("Next turn"), then both lit ("This turn"); a 2-turn power '
      + 'reads one empty pip, then lit. More than 6 pips draws the last 6, with the turns left as a small number while the '
      + 'row is empty. On the medallion the pips sit directly under the name pill. An End of Turn cadence MINION (Bellringer '
      + 'Voss, Frontdrake, Money Maker, Stonehorn Archivist) shows ONE gem on a small plate under its medallion, in the Shop '
      + 'only: grey on a turn it does not fire (so grey on the turn it is placed), gold and pulsing for the whole Shop turn '
      + 'whose End of Turn fires it. The pips, their words and the gem come from one model fed by the engine helpers in '
      + 'packages/sim/src/turnCountdown.ts, which read the state and constants the engine fires on. Tooltips and card text '
      + 'keep their worded countdown.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'i want to clean up our \'xt\' pills like this, re-pete, etc. I want it to be much more clear when things are going to open, same with minions that count down, like Voss.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'maybe it should also follow this logic, and be empty, then 1 full, then 2 full and pulsing' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'when it is placed, the pip should show like this. at the start of the next turn it should fill and pulse showing that this turn it\'ll copy.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'this pill does not need to stay in combat.' },
      { kind: 'code', ref: 'packages/ui/src/TurnPips.tsx (turnPipModel, TurnPips, CadenceGem); packages/sim/src/turnCountdown.ts; packages/ui/src/StatusBar.tsx heroPowerCountdownOf; packages/ui/src/cardText.ts stepProgress; packages/ui/src/Card.tsx; packages/ui/src/styles.css .turnpips .cadgem' },
    ],
    currentBehaviour:
      'Conforms since 2026-12-03 (feat/countdown-pips). The minion gem sits 2 to 4 px under the medallion at every card size '
      + '(measured on 99, 124 and 199 px cards). A large hover card keeps its own seat under the plate.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/TurnPips.test.tsx', 'packages/ui/src/turnPipsBadges.test.tsx', 'packages/ui/src/repeteSecondHandBadge.test.ts', 'packages/sim/src/turnCountdown.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-RUNE-CADENCE-ARMED-01',
    title: 'A cadence that pays at the start of a turn arms on the turn before, and its tip says when in words',
    statement:
      'A rune or quest that pays at a turn setup (Muckbroker, Clockwork Promotion, Rare Goods, Rune of the Deep, the Gifts, '
      + 'Rune of the Summit, a quest repeat) is ARMED on the Shop turn before the payout: every pip lit and pulsing gold, the '
      + 'way Bellringer Voss lights on the turn he fires. The turn it is bought (or just paid) its pips are empty. Its '
      + 'tooltip footer shows the same pips with "Next turn" or "In 2 turns", never an x/N count like "0/2". The engine '
      + 'helpers in packages/sim/src/turnCountdown.ts flag these countdowns `atStart`; an End of Turn countdown (Voss, hero '
      + 'powers) still arms only on the turn it fires.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04', quote: 'the voss here lit up correctly - the rune didnt. the rune is not "arming" to signal that they\x27ll get the card next turn.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04', quote: 'the bar at the bottom could say "Next turn" and "In 2 turns" as well.' },
      { kind: 'code', ref: 'packages/sim/src/turnCountdown.ts (TurnCountdown.atStart, runeTurnCountdown, questRepeatCountdown); packages/ui/src/TurnPips.tsx turnPipModel; packages/ui/src/runeTipBody.tsx' },
    ],
    currentBehaviour:
      'Conforms since 2026-12-04 (fix/rune-cadence-armed). Before it, a start-of-turn countdown read turnsLeft 1 at best in '
      + 'the Shop, so its pips never filled or pulsed, and the tip footer showed the raw tick ("0/2").',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeCadenceArmed.test.tsx', 'packages/sim/src/turnCountdown.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-TEXT-POWER-TIP-SECTIONS-01',
    title: 'With an Ancient picked, the hero power tip has two sections: the power, then the Ancient',
    statement:
      'Once an Ancient is picked, the hover on your hero power shows the power\x27s own rule on top with its kind beside the name '
      + '(Passive, Once per turn), then the Ancient in its own section tinted in its colour: its name, its limit beside the name '
      + '(Twice per combat) and what it adds. Live readouts (2 left this combat, Pummel 0/400) sit only in the footer, in the '
      + 'Ancient\x27s colour, and a tip with nothing live has no footer. When the Ancient rewrites the power instead of adding to it, '
      + 'the top shows the power as it now works and the section says what the Ancient changed. A number that is part of a '
      + 'sentence\x27s own rule stays in the sentence. Every number the combined text printed is still printed. The sections are '
      + 'cut from the pairing\x27s one text by the engine, never written twice.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Kevin, Claude Code session 2026-12-09', quote: 'we need to work on our hero power descriptions and how they show when an ancient is selected' },
      { kind: 'owner-chat', ref: 'Kevin, Claude Code session 2026-12-09 (concept A of three, then ten pairings)', quote: '2 sections is the cleanest for sure' },
      { kind: 'code', ref: 'packages/sim/src/ancients.ts ancientPowerParts; packages/sim/src/recruit.ts heroPowerParts; packages/ui/src/StatusBar.tsx; packages/ui/src/PowerTipFoot.tsx; packages/ui/src/tooltips.css (.hptip-anc-sec)' },
    ],
    currentBehaviour:
      'Conforms, built 2026-12-09 (feat/power-tip-two-sections) on your own main power in the Shop and in combat. The foe\x27s '
      + 'power tip and the match details seat still show the static power only. A rewritten power does not yet colour the changed words.',
    example: 'Darah with the Ancient of War. Top: Swap, Once per turn, its rule. Section: Ancient of War, Twice per combat, the Pummel rule. Footer: 2 left this combat, Pummel 0/200, 0 banked.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientPowerParts.test.ts'], lastVerifiedAt: '2026-12-09' },
  },
  {
    id: 'R-TEXT-POWER-TIP-FOOT-01',
    title: 'A hero power tip is framed by a title band and a footer strip',
    statement:
      'Every hero power hover (your power, a second power, the foe\'s power in combat, the match details seat) has a title '
      + 'band across its top and a footer strip across its bottom, in one navy and gold look. The band holds the power\'s '
      + 'name on the left and, when an Ancient is picked, the Ancient\'s full name on the right in that Ancient\'s own colour, '
      + 'with no parentheses. The footer names the kind of power on the left (Passive, Once per turn, Once per game, Twice '
      + 'per game) and the live state on the right: the turn pips with their words ("Next turn", "This turn", "Unlocks in 2 '
      + 'turns"), else "Used", "Spent", a price like "3 Gold", or a live tally. Nothing repeats: no "passive" tag beside the '
      + 'title, no floating status pill, and no Ancient pill under the medallion. A surface that only knows the static power '
      + 'shows the kind alone. Rossler gets this same tip once his face is picked, titled with the face and with its rule printed once; only before the pick does his power open the card that browses the three faces.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-15 (Rossler)', quote: 'fix rossler\'s hero power so it looks normal, like thej rest of the heroes' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'improve the \'passive.\' \'once per turn\' pill. can we bake it into the bottom of the panel?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'remove the ancient of x pill below the hero powers, it\'s unnecessary. just have the ancient\'s name not in parentheses in the hero power title line on the right in its flavor color.' },
      { kind: 'code', ref: 'packages/ui/src/PowerTipFoot.tsx; packages/ui/src/StatusBar.tsx; packages/ui/src/CombatOpponent.tsx; packages/ui/src/matchDetails/SeatPower.tsx; packages/ui/src/tooltips.css .hptip-foot; packages/ui/src/styles.css .herotip-head' },
    ],
    currentBehaviour: 'Conforms since 2026-12-03 (feat/countdown-pips).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/PowerTipFoot.test.tsx', 'packages/ui/src/matchDetails/seatPower.test.tsx'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-TEXT-RUNE-TIP-FOOT-01',
    title: 'A rune tip wears the hero power tip\x27s frame: a title band, and a footer only for a live counter',
    statement:
      'Every rune hover (your rune rack, the foe\x27s runes in combat, the opponent frame, the lobby rail scout card) has the '
      + 'hero power tip\x27s title band across its top with the rune\x27s name. There is no "Rune · active" pill. A rune with a '
      + 'live counter shows the hero power tip\x27s footer strip: "Rune" or "Epic rune" on the left, the counter on the right '
      + '(like "2/5"). A rune with no counter has no footer.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04', quote: 'give rune mouseovers the same makeover that hero power tooltip got. rune active doesnt need to be shown, that\x27s redundant information. but counters or w/e could be shown in the bottom panel' },
      { kind: 'code', ref: 'packages/ui/src/runeTipBody.tsx; packages/ui/src/CombatOpponent.tsx; packages/ui/src/OpponentFrame.tsx; packages/ui/src/PowerTipFoot.tsx' },
    ],
    currentBehaviour: 'Conforms since 2026-12-04 (feat/rune-tip-footer). Before, every rune tip ended in a "Rune · active" pill, with the counter appended to it.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runeTipFoot.test.tsx'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-COMBAT-FOE-TALLY-SEAT-01',
    title: 'In combat the opponent\x27s Avenge tally floats close under its own card, clear of your row',
    statement:
      'In combat the opponent\x27s minions sit right above yours, so a counter seated at the normal distance below the card '
      + 'hung into the gap where your minion\x27s tier shield starts and was partly covered. The opponent\x27s counter sits '
      + 'closer under its own card instead. It is raised, not drawn on top of your row: your minions keep their normal layering.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04', quote: 'avenge counter on opponents is a little low and can be slightly eclipsed' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04 (follow-up)', quote: 'dont draw it on top, just raise it a bit so it\x27s floating closer to the oval' },
      { kind: 'code', ref: 'packages/ui/src/styles.css .unit.foe .card:not(.plated) .stepcounter.cseat' },
    ],
    currentBehaviour: 'Conforms since 2026-12-04. Before, the opponent\x27s tally used the same seat as yours (a quarter card width below the card).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/foeTallySeat.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-TEXT-AVENGE-TALLY-01',
    title: 'Every Avenge counter is a tally that counts up, one mark per death, and animates each mark in',
    statement:
      'An Avenge counter, a minion\'s or a hero power\'s, is a tally: one mark per friendly death the Avenge needs. Marks fill '
      + 'as deaths land (counting up), each new mark strokes in as it lands, beat by beat in a fight, the same for '
      + 'spectators and replays. On the last mark it fires and resets; a minion\'s stays full until its Avenge effect has lit the frame (R-FX-AVENGE-FIST-01). A mark that was already lit when the tally appears '
      + '(a Skip, a remount) lands still. A hero Avenge whose count jumps straight from the next-to-last mark to empty '
      + 'flashes full for a moment first, so the fire reads. Marks group in fives (four strokes and a fifth across them), '
      + 'so Avenge (8) is a crossed five and three. A hero power\'s tally sits directly under its name pill, never over the '
      + 'art. A minion\'s tally holds for the whole fight. The counts come from the engine: the replay\'s death fold for a '
      + 'minion, and `ancientAvengeTally` (read off `ancientAvengeCountdown`) for a hero.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'also for avenge - can we move to a tally look and have the tally animate when it counts up?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'fix up the hero power pill so it is a bit larger and cleaner/looks more in line with this aesthetic, and put the tally below the hero power name' },
      { kind: 'code', ref: 'packages/ui/src/AvengeTally.tsx; packages/ui/src/cardText.ts stepProgress (avenge); packages/ui/src/Card.tsx; packages/ui/src/StatusBar.tsx .hpsub; packages/sim/src/ancients.ts ancientAvengeTally' },
    ],
    currentBehaviour: 'Conforms since 2026-12-03 (feat/countdown-pips); a minion\'s tally empties 670 ms after the death at 1x since 2026-12-27 (380 ms before). The rune rack\'s Avenge meters still print x/N text.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/AvengeTally.test.tsx', 'packages/ui/src/avengeFist/avengeFist.test.ts'], lastVerifiedAt: '2026-12-27' },
  },
  {
    id: 'R-TEXT-COUNTER-LOOKS-01',
    title: 'Pummel counts in hit marks, a Quest on a parchment plate, every other count in diamonds',
    statement:
      'No counter under a minion is plain x/N text. Three looks cover the counts the Avenge tally, the Gold plate and '
      + 'the turn gem do not. PUMMEL is hit marks: a red rimmed plate with five slanted red slashes that fill from the '
      + 'bottom as damage is dealt, then the damage left. Red is Pummel\'s alone. A QUEST is the parchment plate: it '
      + 'fills from the left and reads have / need, and the done flare is the same plate, full. EVERY OTHER count (the '
      + 'Shop action counters and the other every N meters) is diamonds: the gold diamonds of the turn countdown, five '
      + 'at most and lit in proportion, with no number; the rim turns gold with a static glow when the next one '
      + 'finishes it, and a count that fires flashes full once and then shows the reset. All three sit on the same small '
      + 'dark plate, in the same seat, in the Shop and in combat on both sides. Fills are one layer scaled on one axis '
      + 'and nothing loops. A counter with a text override keeps its text.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-16', quote: 'the pummel hit marks is great though' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'I like the pummel hit marks concept' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'I think the diamonds for the general shop ones are ok' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'the new counter here should not have the number, only the diamond nodes' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'just go back to the parchment option I think, that\'s simple and makes sense' },
      { kind: 'code', ref: 'packages/ui/src/StepCounters.tsx; packages/ui/src/cardText.ts stepProgress (pummel); packages/ui/src/Card.tsx' },
    ],
    currentBehaviour: 'Conforms since 2026-12-18 (feat/counter-looks; the diamonds lost their number in fix/step-diamonds-no-number). Not yet seen in the game by the builder.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/StepCounters.test.tsx'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-TEXT-GOLD-PLATE-01',
    title: 'A Gold spend counter is a plate that fills with gold and counts the Gold left down',
    statement:
      'A minion whose effect fires on Gold spent (every N Gold, or a repeat per N Gold spent this turn) shows its counter '
      + 'as the Gold plate, never as x/N text: the small dark plate the Avenge tally uses, filling with gold from the left '
      + 'as Gold is spent, with one number, the Gold still to spend. It carries no coin: the Spend medallion on the card above already says Gold. The number counts down and '
      + 'the fill counts up. When the Gold in hand is enough to finish it, the rim turns gold with a static glow. The '
      + 'spend that fills it shows the plate full for a moment, then it resets to empty with the whole count to go. It '
      + 'is a Shop readout: no Gold is spent in a fight, so combat shows none. The fill is one layer scaled on X and '
      + 'nothing loops. The counts are the engine\'s own meters (`goldTick`, the turn\'s Gold spent).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-15', quote: 'come up with a new way to show gold spent mechanics like we have for tally etc, but it should be its own way' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-15', quote: 'i like the meter and the coins should count down - for the gold spend mechanic. the filling plate one' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-15', quote: 'The spend coin in the bar is redundant and doesn\'t need to be there since it\'s above it in the minion oval' },
      { kind: 'code', ref: 'packages/ui/src/GoldPlate.tsx; packages/ui/src/cardText.ts stepProgress (gold); packages/ui/src/Card.tsx; packages/ui/src/Recruit.tsx boardViews (goldHeld)' },
    ],
    currentBehaviour: 'Conforms since 2026-12-15 (feat/gold-spend-plate).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/GoldPlate.test.tsx'], lastVerifiedAt: '2026-12-15' },
  },
  {
    id: 'R-HUD-POWER-COUNTERS-01',
    title: 'The hero power cluster: the cost on the medallion, no name pill, the power\'s counters, then the Ancient\'s',
    statement:
      'The main hero power\'s Gold cost is the gold coin on the medallion\'s top-left rim. Above the medallion sits one row '
      + 'of counters, always shown, growing right from the medallion\'s left edge so it never reaches the rune nodes. There '
      + 'is no name pill, not even on hover, focus or a touch hold: the hover tip\'s title band names the power. A live value '
      + '(x/y progress, banked Gold, a stored value) prints as text on the art. The power\'s own counters come first (turn pips, its Avenge tally or uses left), in the navy '
      + 'and gold. The picked Ancient\'s counters come after them, each rimmed in that Ancient\'s colour with a dot of it on '
      + 'the corner: its Avenge tally, its Pummel progress as "x/y" (damage dealt toward the next payout, climbing hit by '
      + 'hit), and its per-fight budgets ("2 left"). Each counter reads its own engine state, so two sources never share a '
      + 'slot or a value. Too many for one row wraps to a second row. The hover tip opens above the column.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'pummel needs an x/y text added for it on hero powers. make it look clean.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'just making sure that rossler\'s hero power will get separate counter/tally based on the hero power and ancient right?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'this looks messy/sloppy, clean this area up massively.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'Make it so the cost chip is back on the hero power itself and have the name only show on mouseover since it isn\'t important to always show' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-03', quote: 'Mouse over doesn\'t even need to show name cause it shows tooltip anyways so don\'t do that' },
      { kind: 'code', ref: 'packages/ui/src/StatusBar.tsx .hphead; packages/ui/src/PowerCounters.tsx; packages/sim/src/ancients.ts ancientCounters, ancientCapCounts, ancientPummelTally, ancientAvengeTally; packages/ui/src/styles.css .hphead' },
    ],
    currentBehaviour: 'Conforms since 2026-12-03 (feat/countdown-pips). The foe\'s power in combat shows its art only, as before.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/powerCountersDual.test.ts', 'packages/ui/src/heroPowerNameAbove.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: "R-GRIFF-TEXT-01",
    title: "Griff prints how many times it can summon itself this combat, from the engine's own cap",
    statement: "Griff's text ends \"(Once per combat)\". When the player owns something that lets it summon itself twice per combat (today only Griff's Nest), the text reads \"(Twice per combat)\" instead, on the Shop, board, hand, Discover, end screen and in combat. The count comes from the same function combat caps on (handSummonOnDeathCap), so the printed count and the real cap cannot drift. A higher cap would print \"(N times per combat)\".",
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04', quote: "give Griff the Engraved keyword. 'Engraved. When a friendly Beast dies in combat, summon this from hand. (Once per combat)' if the player has a griff rune or something that allows a card to be summoned twice per combat, let the text then say (Twice per combat)" },
      { kind: 'code', ref: 'packages/core/src/handSummonCap.ts handSummonOnDeathCap; packages/core/src/combat/simulate.ts handSummonOnDeath; packages/ui/src/cardText.ts handSummonCapText via runeRewrittenText (griffsNest flag, built in instView.ts, Recruit.tsx runeTextFlagsOf and Unit.tsx)' },
    ],
    currentBehaviour: "Conforms since 2026-12-04 (content/griff-engraved). A served foe's Griff in combat reads its printed count, like every other rune-flag text on the foe side (an enemy snapshot carries no run flags to the card text).",
    contentIds: ['b2_griff', 'rune_griffs_nest'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/griffCapText.test.tsx', 'packages/sim/src/griffEngraved.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-GILD-AURA-ONCE-01',
    title: 'The Undead Aura counts once on a triple',
    statement: 'A Gilded Undead made from copies gets the Undead Aura once, whichever card raised it (Forsaken Mage, Deathswarmer, Gulaag, Lantern of Souls, a rune). A 2 Attack minion under a +10 Aura triples into 4 + 10 = 14. Every other buff on the copies still adds up (R-GILD-STATS-01). A Gilded minion summoned in the Shop also counts the Aura once, as in combat. Beast, Imp and Attachment Auras still add up per copy, on purpose (owner 2026-12-24: "They\u2019re all a bit unique so no keep as is").',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner and Mike on Discord, 2026-12-24 (screenshot), after a player report', quote: 'If you have a 2 attack minion with +10 attack aura and you triple it. Then it\u2019s a 4 attack minion with +10 aura? / becomes a 4 attack minion with 10. Yup' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts goldenStatsFromCopies; packages/sim/src/recruit.ts shopArena summonToken' },
    ],
    contentIds: ['forsakenweaver', 's6_deathswarmer', 's6_u_gulaag', 'lanternofsouls'],
    currentBehaviour: 'Fixed 2026-12-24. The part of the Aura written into each copy (Forsaken Mage and co.) was added up three times, so the example gave 34; the Lantern part was already right.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/spearWardenGilded.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: 'R-UNDEAD-AURA-ROW-01',
    title: 'The BUFFS list shows the whole Undead Aura in one row',
    statement: 'Inspecting an Undead lists one "Undead Aura" row with the full live amount, whichever cards raised it and whenever the minion was made, on the board, in hand and on a Shop offer. The rows add up to the stats shown.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report passed on by the owner, 2026-12-24 (screenshot)', quote: 'it\u2019s not showing on the BUFFS inspect (I think all undead aura doesn\u2019t show on inspect)' },
      { kind: 'code', ref: 'packages/ui/src/instView.ts withAuraRow; packages/ui/src/Recruit.tsx shopView' },
    ],
    contentIds: ['lanternofsouls', 'forsakenweaver'],
    currentBehaviour: 'Fixed 2026-12-24. Lantern of Souls never had a row, and the other sources only had one on Undead that were already in play.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/undeadAuraRow.test.ts', 'packages/ui/src/goldenOfferStats.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: 'R-RODRICK-GILDED-01',
    title: 'A Gilded Keeper Rodrick summons one Gilded Spear Warden',
    statement: 'Gilded Keeper Rodrick reads "Rise. Echo: summon a Gilded Spear Warden." It summons one Gilded Spear Warden, not two plain ones, in the Shop and in combat. Season 1 only; the Set 3 Warden Rodrick is unchanged.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner, 2026-12-24', quote: 'Gilded keeper Rodrick should summon 1 gilded spear warden not 2 basic.' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/undead.ts (fixed + goldenTokens)' },
    ],
    contentIds: ['s6_u3_rodrick', 'knit'],
    currentBehaviour: 'Conforms since 2026-12-24. Before, it summoned two plain Spear Wardens.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/spearWardenGilded.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: 'R-SPEARWARDEN-GILD-01',
    title: 'A Gilded Spear Warden wears its death bonus exactly doubled',
    statement: 'A Gilded Spear Warden has +8/+4 for every Spear Warden that died this game: exactly twice the plain +4/+2, for deaths before and after it was Gilded, in the Shop, in combat and after it Rises. Gilding from three copies (or two) also lands on exactly double: the bonus belongs to the card, so the copies do not add theirs together. Any other buff on the copies still adds up (R-GILD-STATS-01). A Gilded Spear Warden dying is still one death. No other card changes.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-24, after the numbers for plain, Gilded and tripled Wardens', quote: 'Gilded spear warden should be gaining double value, are they not? ... Okay fix it' },
      { kind: 'code', ref: 'packages/core/src/gild.ts enchantMul / gildEnchantGain, read by simulate.ts (noteCardDeath, applyAuras, applyCombatGains), recruit.ts (gildMinion, riseReturn, the Shop buy) and reducer.ts goldenStatsFromCopies' },
    ],
    contentIds: ['knit'],
    currentBehaviour: 'Fixed 2026-12-24. A Gilded Warden gained the single +4/+2 per death, a triple added up all three copies\x27 past bonuses, and a Rise dropped it back to the single rate.',
    example: 'Three Wardens have died. Your Gilded Warden is 32/16 (8/4 plus 24/12). A fourth dies and it is 40/20.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/spearWardenGilded.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: 'R-TEXT-DEATH-TALLY-COMBAT-01',
    title: 'A death-count tally (Season 1 Grim, Spear Warden) moves in combat on the death that feeds it',
    statement:
      'A card whose text reads a run-wide death count (Season 1 Grim: "Improves for every Grim killed this game", '
      + 'Spear Warden: "+4/+2 for every Spear Warden that died this game") prints the CURRENT grant and count in combat, '
      + 'on both sides. Each death that the engine counts (a real, Rise or Rebirth death of a body with a cardDeathScaler '
      + 'marker) raises the printed number on that death\'s beat. The combat value is the side\'s value coming into the '
      + 'fight plus the deaths replayed so far; once the player\'s fight settles, the run value alone (no double count).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21 (screenshot: Grim, "5 killed so far", unchanged as Grims died)', quote: 'please make sure they do update in combat appropriately, same with Mort etc' },
      { kind: 'code', ref: 'packages/core/src/combat/simulate.ts noteCardDeath; packages/ui/src/useCombatReplay.ts stepFrameFold (deathTally, deathTallyStep, readsDeathTally), withDeathTally; packages/ui/src/Unit.tsx cardBuffs; packages/ui/src/cardText.ts grimKillText, cardTypeTallyText' },
    ],
    currentBehaviour: 'Conforms since 2026-12-21 (fix/s1-combat-live-text). Before, the combat text read the frozen pre-fight run value until settle. A Duos teammate\'s team-wide Salandaman deaths (sent mid-fight) are not folded live yet.',
    contentIds: ['s6_grim', 'knit'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/season1CombatLiveText.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-TEXT-S1-FORK-RUNE-01',
    title: 'A Season 1 fork prints the rune rewrite its engine already pays (Kennelmaster under Good Boy)',
    statement:
      'When a rune changes what a card does and the engine applies it to the Season 1 fork of that card, the fork\'s text '
      + 'carries the same rewrite on every surface. Kennelmaster\'s fork under Rune of the Good Boy prints its live grant '
      + 'as +N/+N, not +N Attack.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21 (Season 1 live text audit)', quote: 'please make sure they do update in combat appropriately, same with Mort etc' },
      { kind: 'code', ref: 'packages/core/src/effects/factories.ts buffOnSummon (s6_kennel); packages/sim/src/recruit.ts buffOnSummon (season1ForkBase); packages/ui/src/cardText.ts runeRewrittenText (season1ForkBase)' },
    ],
    currentBehaviour: 'Conforms since 2026-12-21 (fix/s1-combat-live-text).',
    contentIds: ['s6_kennel', 'rune_good_boy'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/season1CombatLiveText.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-RECALLER-TEXT-01',
    title: 'Recaller\'s live text keeps its Equip wording once a Shop spell is cast',
    statement: 'Recaller is an Equip minion (Equip Recollection). Once a Shop spell has been cast this turn, its text names that spell inside the same Equip wording, Gilded included, on every surface that prints live text. It never falls back to the old Shout wording. When the last Shop spell this turn is Tune-Up, which Recollection never copies, the text shows the printed rule with no spell name.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: 'The text on Recaller is the old shout text but it is giving the equipment (player report on Discord, shared by the owner)' },
      { kind: 'code', ref: 'packages/ui/src/cardText.ts copyCastSpellText; packages/content/src/equipment.ts RECOLLECTION' },
    ],
    currentBehaviour: 'Fixed 2026-12-21. Before: from the first Shop spell of a turn on, Recaller read "Shout: get a copy of X", left over from before the 2026-12-11 change to an Equip minion.',
    contentIds: ['d2_recaller'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/recallerLiveText.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-TEXT-TARGETFRIENDLY-01',
    title: 'A card that can only target your own minions says "friendly" in its text',
    statement:
      'When a card can only target your own minions (never a Shop minion), its text names the target as "a friendly '
      + 'minion" (or "a friendly <tribe>"). A bare "a minion" means the card can also target the Shop. A card limited to '
      + 'one tribe may name just the tribe (R-TEXT-TARGETTRIBE-01).',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: "Eyes of Aresmar doesn't allow targeting shop but also does not say friendly on the card." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21 (the seven other friendly-only cards)', quote: 'Fix all seven' },
      { kind: 'fix-pr', ref: 'fix/aresmar-friendly-text (#3285): packages/content/src/cards/set1/spells.ts, set2/spells.ts, set2/tokens.ts' },
    ],
    currentBehaviour:
      'Conforms, FIXED 2026-12-21. Eight friendly-only cards printed a bare "a minion": Eyes of Aresmar, Last Stand, '
      + 'Executioner\'s Edge, Field Maneuvers, Flutter, and the Warding, Splintered and Dark Rubies. Each now says "a friendly '
      + 'minion"; their targeting is unchanged. The test sweeps every live friendly-only card (archived cards excepted).',
    example: 'Eyes of Aresmar: "Make a friendly Tier 4 or lower minion Golden."',
    contentIds: ['aresmar', 'laststand', 'executionersedge', 'fieldmaneuvers', 'sp_flutter', 'warding-ruby', 'splintered-ruby', 'dark-ruby'],
    enforcement: { kind: 'scenario', refs: ['packages/content/src/friendlyTargetText.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-TEXT-NEXT-SPELL-01',
    title: 'Anything that casts or copies a spell you already cast shows which spell, before it pays',
    statement:
      'A rune, an Equipment or a minion that casts again or copies a spell you already cast always shows WHICH spell that is right '
      + 'now. A rune (on the rack, in the hero slot, on the lobby rail) and an Equipment print a "Now:" line with the spell\'s name and '
      + 'picture in their tip, and say so when no spell counts yet. Sequencing names the first spell of the current sequence and how '
      + 'many more different spells it needs. A minion shows the spell\'s own card beside its hover popup. Each reads the same '
      + 'record its effect reads, so a spell that is never copied (Tune-Up for Recollection, Second Draft for Spellvault Drake) is never promised.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-22 (Suulomade on Discord, passed on by the owner as "ui fix")', quote: 'Could you squeeze in UI for showing what spell is going to be cast for the spell casting runes and equipment? Like Recollection equipment and Sequencing rune. End of Turn ones etc too.' },
      { kind: 'code', ref: 'packages/ui/src/nextSpell.ts; packages/ui/src/questText.ts questRewardLiveText, questRewardLiveCardId; packages/ui/src/runeTipBody.tsx' },
    ],
    currentBehaviour: 'Conforms since 2026-12-22. Before: Recollection (the Equipment) and Recurrence named no spell, Sequencing listed its spells without saying which one it pays, and Spellvault Drake named Second Draft, which it never copies.',
    contentIds: ['rune_recollection', 'rune_recurrence', 'rune_sequencing', 'd2_recaller', 'd2_spellvault', 'stewardofspells'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/nextSpell.test.tsx'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-TEXT-EQUIP-TIP-01',
    title: 'The Equipment tip wears the hero power tip\x27s frame, and says each thing once',
    statement:
      'The Equipment slot\x27s hover has the hero power tip\x27s title band and footer strip. The band holds the name, with "Gilded" on '
      + 'the right for the Gilded version. Then what it does, in whole sentences that make sense with no minion beside them. '
      + 'The footer has the charges on the left ("2 charges left", "3 charges left (1 shared)", "No charges left") and '
      + '"Not enough Gold" on the right, only while a charge is left. Amplified is a sentence of its own. The name is printed once and '
      + 'no two facts are joined with a dot.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Project thread, 2026-12-30, on a picture of the Gilded Pourman\x27s Keg tip', quote: 'text here is biffed, maybe others are too? please take a pass here' },
      { kind: 'code', ref: 'packages/ui/src/EquipTip.tsx; packages/ui/src/StatusBar.tsx; packages/content/src/equipment.ts' },
    ],
    currentBehaviour:
      'Conforms since 2026-12-30. Before, "· gilded" sat on a line of its own and the last line read "2 charges left for Pourman\x27s Keg · not '
      + 'enough Gold". Builder readings the owner has not confirmed: the hero power frame as the shape, and Disperse\x27s slot text naming '
      + 'Everything where its card says "this minion".',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/equipTip.test.tsx'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-ORCHESTRAL-BUFFS-01',
    title: 'The Buffs panel counts the Orchestral improves, as "Orchestral xN"',
    statement:
      'Once a player\'s Orchestral minions have improved, the Buffs panel has a row named Orchestral with the value xN. N is how '
      + 'many times they have improved this game (a Gilded improve counts as 2). What one improve is worth to each minion is that minion\'s own amount (R-S6-ORCHESTRAL-01), so the row shows no stats. '
      + 'It rises live in combat, stays for the rest of the game, and also shows on the opponent\'s Buffs panel and in the buffs of a finished game.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner (Kevin), 2026-12-30, screenshot of the Buffs panel', quote: 'orchestral buff counts should show here as well, as orchestral xY' },
      { kind: 'owner-chat', ref: 'Owner (Kevin), 2026-12-30 (each minion improves by its own amount, so only a count fits them all)', quote: "the phil harmonic sell improve should improve conductor etc by THEIR improve amount, so 2/2 instead of phil's 1/1" },
      { kind: 'code', ref: 'packages/sim/src/runBuffRows.ts orchestralBuffRow, gatherRunBuffs; packages/ui/src/runBuffs.ts combatBuffDelta, gatherSnapshotBuffs' },
    ],
    currentBehaviour: 'Conforms since 2026-12-30.',
    contentIds: ['s6_n2_conductor', 's6_n_symphony', 's6_n_phil'],
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/runBuffsPanel.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-MEDAL-ECHO-RISE-01',
    title: 'Echo outranks Rise on the medallion',
    statement:
      'When one body has both an Echo and Rise, printed or granted, the medallion shows the Echo skull, whatever the '
      + 'text order: Rise already shows as the aura around the body. The Echo takes the Rise\'s place in the usual '
      + 'precedence, so a badge that already beat the Rise still wins, and a Watcher eye still outranks the Echo '
      + '(R-MEDAL-EYE-01). A body with Rise and no other badge shows the Rise hand.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (screenshot of Harry wearing the Rise hand)', quote: 'harry should have the echo medallion over rise' },
      { kind: 'code', ref: 'packages/ui/src/mechIcon.ts (MEDALLION_OUTRANKS in resolveMech)' },
    ],
    contentIds: ['s6_k_harry', 'u3_noggin', 's6_u3_rodrick'],
    currentBehaviour:
      'Conforms as of 2026-12-31. The owner named Harry; the rule is written for every body with both, so Noggin and '
      + 'Keeper Rodrick, whose text also opens with Rise, moved from the hand to the skull with it.',
    example: 'Harry ("Ward. Rise. Echo: cast a Ruby on a friendly minion.") shows the Echo skull; Rising Pup ("Taunt. Rise.") keeps the hand.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-MEDAL-QUEST-01',
    title: 'A Quest minion and an Evolve minion wear the scroll and quill',
    statement:
      'Every Quest minion (it prints "Quest: ... Reward: ...") shows the scroll and quill at the base of its frame, in the '
      + 'Shop, hand, board, combat and the Compendium. It races under the usual precedence, so another badge its text '
      + 'mentions first would win. An Evolve minion wears the same scroll (owner 2026-12-31), but only the picture is shared: '
      + 'it is still not a Quest minion for anything else (R-EVOLVE-NOT-QUEST-01). On a normal card the scroll reads as silver, '
      + 'like the other medallions; on a Gilded card it keeps its gold.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-31', quote: 'do we have a quest medallion? what exists that we may be able to use?' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (picking from four shown: A scroll and quill, B goal flag, C map trail, D treasure chest)', quote: 'A' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (his medallion picks)', quote: 'lets change the medallion from the chart to the quill and paper scroll for evolve' },
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (the scroll on cards)', quote: 'can you make the color a bit more silver? its a bit tan' },
      { kind: 'code', ref: 'packages/ui/src/mechanics.ts (the quest entry), packages/ui/src/mechMedallion.ts mechMedallionDesatVar, apps/web/public/medallions/quest.webp' },
    ],
    contentIds: ['s6_dw_piggy', 's6_k_rookieminer', 's6_eugie', 'n2_whitebeltwalter'],
    currentBehaviour: 'Conforms as of 2026-12-31. Before, Quest and Evolve minions showed no medallion at all. Evolve is its own mechanic in code and borrows the art.',
    example: 'Piggy ("Quest: Sell 5 minions. Reward: +1 max Gold.") shows the scroll, and so does Earphones ("When you trigger 4 Shouts, Evolve into Earwing.").',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts', 'packages/ui/src/mechMedallion.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-MEDAL-WATCHER-02',
    title: 'A unit that reacts to somebody else wears the Watcher eye',
    statement:
      'A minion whose effect answers another minion (its death, its stat gain), an attack made on it, or something the player does shows the Watcher eye, however the engine wires it. It never shows the Echo skull unless something happens when IT dies.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (picks pasted from the medallion review page)', quote: 'Backdraft: Echo to Watcher' },
      { kind: 'code', ref: 'packages/ui/src/mechanics.ts, packages/ui/src/mechIcon.ts, packages/ui/src/epicMedallion.ts' },
    ],
    contentIds: ['dm_backdraft', 'n2_echomimic', 'n2_huntsman', 's6_dm_isaac', 's6_b_twotusk', 'dw_vaultlord', 'b2_griff', 'k_hothands', 'd2_flashover_lit', 's6_u_waster', 'n2_ninefold'],
    currentBehaviour: 'PARTIAL as of 2026-12-31: the units listed conform. The effects are named one by one (REACTIVE_DO), so a new passive reaction must be added there.',
    example: 'Backdraft ("When a friendly Demon dies, deal 3 damage to a random enemy.") shows the eye.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-MEDAL-KEYWORD-LAST-01',
    title: 'A standing combat keyword gives way to what the unit does',
    statement:
      'When a minion has Rise with a Start of Combat, Cleave with a Rally, or Critical Strike with a Spend or Watcher effect, the medallion shows the effect, not the keyword, whatever the text order. A minion with only the keyword still shows it.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (picks pasted from the medallion review page)', quote: 'Kong: Cleave to Rally' },
      { kind: 'code', ref: 'packages/ui/src/mechanics.ts, packages/ui/src/mechIcon.ts, packages/ui/src/epicMedallion.ts' },
    ],
    contentIds: ['b2_kong', 'dm_chosenfiend', 'd2_warflame', 'dw_mountainbond', 's6_u_quote'],
    currentBehaviour: 'Conforms as of 2026-12-31. Kennelmaster keeps the Avenge fist by the same picks.',
    example: 'Kong ("Flurry. Cleave. Rally: give your Beasts +8/+8.") shows the Rally flag; Broad-Axe Brakka ("Cleave.") shows Cleave.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-MEDAL-MULTIPLIER-01',
    title: 'A unit that makes something happen extra times wears the multiplier gem',
    statement:
      'A minion whose standing effect makes a trigger, cast or charge happen additional times wears the multiplier gem in place of any other medallion. The list is curated by card id.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner 2026-12-31 (picks pasted from the medallion review page)', quote: 'Suulomades: No badge to Multiplier gem' },
      { kind: 'code', ref: 'packages/ui/src/mechanics.ts, packages/ui/src/mechIcon.ts, packages/ui/src/epicMedallion.ts' },
    ],
    contentIds: ['s6_suulomades', 'd3_morro', 's6_n2_grandarchitect', 's6_k_danny'],
    currentBehaviour: 'Conforms as of 2026-12-31 for the units in EPIC_UNITS; a new multiplier must be added there by hand.',
    example: 'Suulomades ("Your targeted spells cast on Dragons from hand cast an additional time.") wears the gem Yazzus wears.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/ui/src/mechIcon.test.ts'],
      lastVerifiedAt: '2026-12-31',
    },
  },
  {
    id: 'R-REFS-EVERYWHERE-01',
    title: 'Anything that gives, makes, casts or names a card shows that card, on every screen',
    statement:
      'Wherever a minion, spell, rune, quest, hero power or Equipment is shown, resting on it (or tapping it on touch) also shows the cards it gives, makes, casts or names, so a choice never needs a trip to another screen. '
      + 'This holds most of all on the screens where the player decides: a Discover, a Choose One, a hero offer, a rune offer. An Equip minion shows its Equipment first, as a card with its price and rule. '
      + 'A card that is handed over brings what it names with it (a rune that gives a Jeweler shows the Chisel too) while there is room: at most three cards stand beside what was hovered. '
      + 'A Choose One option shows only its own cards. A group (an Ale, a Special Ruby, a Reveler, a Whisper, a Gift) shows one of the group, drawn each time. A card named only as an exception is not shown. '
      + 'Yours print what you would get right now; anybody else\x27s print the printed card. The preview never lies over the words it explains when there is room beside them, and a Choose One preview stands clear of both options. '
      + 'The cards are found from the rules text and the effects, so new content needs no list.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, project thread 2027-01-01', quote: 'there are certain discover moments where when you hover a card, it may be an equip unit that you can select from the discover, but you actually don\x27t see the equip card also on hovering over the unit. [...] it\x27s extremely important that the player has all of the information available to them without having to navigate during those big decision moments.' },
      { kind: 'owner-chat', ref: 'Mike, project thread 2027-01-01, on a picture of a Choose One', quote: 'the splintered Ruby looks like it\x27s encroaching on the two options. Can we make sure this is appropriately off to the side?' },
      { kind: 'owner-chat', ref: 'Mike, project thread 2027-01-01', quote: 'Can you also validate that all of these adjustments are possible on mobile as well?' },
      { kind: 'code', ref: 'packages/ui/src/cardRefs.ts (which cards); packages/ui/src/refPreviewPlacement.ts (refAnchor); packages/ui/src/refViews.ts (their faces and numbers); packages/ui/src/Card.tsx (autoRefs); packages/ui/src/NamedCardsLayer.tsx (data-refs)' },
    ],
    example: 'A Discover offers a Jeweler. Resting on it shows the Jeweler, the Chisel (2 Gold: get 4 Rubies) and a Ruby.',
    currentBehaviour:
      'Built 2027-01-01. Before, Discover and Choose One options, units in a fight, end screens and saved teams showed no second card, the Equipment was never shown as a card anywhere, and owned runes, quests, hero powers and the Equipment slot only named theirs. '
      + 'The limit of three, the one card per group and leaving out exceptions are ours, not yet confirmed by the owner. Patch notes and the small boards that open no hover at all are unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/refsEverywhere.test.tsx', 'packages/ui/src/refViews.test.tsx'], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: 'R-REFS-DENIED-01',
    title: 'A previewed card the rule says you do not get is faded and stamped "Not granted"',
    statement:
      'When a rule names a card only to say it is not handed over ("a Gold Pouch instead of a Triple Reward", "It does not give a Triple Reward"), its preview is greyed out under a red "Not granted" stamp, so it never reads as part of the reward. The card that is handed over keeps its full color. It is found from the words, for any hero, rune or card.',
    domain: 'text',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, project thread 2027-01-01, on a picture of Midas\x27s power', quote: 'we need to show in this case that the triple reward is not being granted. How can we do that?' },
      { kind: 'code', ref: 'packages/ui/src/cardRefs.ts (deniedCardNames); packages/ui/src/refViews.ts (withTheirOwn); packages/ui/src/styles.css (.refdenied)' },
    ],
    example: 'Midas: the Gold Pouch in full color, the Triple Reward grey with "Not granted" across it.',
    currentBehaviour: 'Built 2027-01-01: Midas, and the Runes of Golden Bell, Gilded Wings and Carved Fate. The look is ours, not yet confirmed by the owner.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/refsEverywhere.test.tsx'], lastVerifiedAt: '2027-01-01' },
  },
];
