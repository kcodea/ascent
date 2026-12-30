/**
 * APPROVED RULES — domain `gilding`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';
import { AVWIN_HANDOFF } from './shared';

export const GILDING_RULES: GameRule[] = [
  {
    id: 'R-AVWIN-05',
    enforcement: { kind: 'oracle', refs: ['temporalWindow'] },
    title: 'Gilding sums permanent card-owned progression additively',
    statement:
      'When copies combine into a Gilded minion, their permanent bonus progression is additive: copies '
      + 'carrying +3/+3 and +2/+2 of permanent progression produce a Gilded minion carrying +5/+5. '
      + 'Temporary combat/turn counters are NOT implied by this ruling and require their own scope '
      + 'treatment.',
    domain: 'gilding',
    status: 'approved',
    evidence: [{ kind: 'owner-handoff', ref: AVWIN_HANDOFF, quote: 'Gilding combines permanent card-owned progression.' }],
    currentBehaviour:
      'Conforms. Since 2026-12-01 (R-GILD-SUM-02) the combine sums the progression of EVERY copy, so the '
      + 'three-progressed-copies question is answered: no copy is dropped. (Was: the top two copies\' `summonBonus`.)',
  },

  // ── GILDING (owner rulings 2026-08-28, decided on the four REVISEd convention cards) ───────────────────
  {
    id: 'R-GILD-01',
    title: 'Gilding doubles the output — with three sanctioned outlier shapes',
    statement:
      'Doubling the output is the safe baseline for a gilded card. Three outlier shapes are sanctioned and '
      + 'must be stated, never assumed: the gild may summon a GILDED TOKEN at the same count instead of more '
      + 'tokens (Dunkey → a gilded Armadiyo); it may RESHAPE the effect rather than its numbers (High King '
      + 'Mykel: one adjacent Shout → both adjacent); or it may buy an EXTRA PROC of the same payload '
      + '(Gemstorm Instigator procs an additional time, printed as double its Rubies). A card whose gild is '
      + 'not the baseline carries authored golden text saying which shape it is.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'decisions.json q-conv-family-avenge (REVISE, 2026-08-28)',
        quote: 'in some cases it summons more minions when gilded, in other cases it summons a gilded token instead. dunkey for example summons a gilded armadiyo, whereas gilded gemstorm instigator would proc an additional time (double its rubies)',
      },
      {
        kind: 'owner-chat', ref: 'decisions.json q-conv-family-castPayoff (REVISE, 2026-08-28)',
        quote: 'some versions double their numbers, some versions double their payoff or be unique. for example, gilded baal doubles its consume quantity, but high king mykel goes from 1 adjacent to both adjacent minions.',
      },
      {
        kind: 'owner-chat', ref: 'decisions.json q-conv-family-echo (REVISE, 2026-08-28)',
        quote: 'i think doubling the output is the safe baseline with outliers being other behavior',
      },
    ],
    currentBehaviour:
      'Encoded in the contract schema as GildedDeltaContract\'s kinds — \'multiply\' (the ×factor baseline), '
      + '\'gilded-token\', \'reshape\', \'extra-proc\' — each carrying a `basis` that says whether the shape was '
      + 'DERIVED from the defs or named by an owner ruling. The extractor derives the shape from the '
      + '`goldenTokens` factory param and a plain-vs-golden text diff, and refuses to guess (kind \'other\', '
      + 'basis \'unresolved\', the gap listed in extraction.unparsed) where it cannot; the contract oracle '
      + 'turns each kind into its own count law and drives the gilded-token claim through the real engine.',
    enforcement: { kind: 'oracle', refs: ['gildingKinds'], lastVerifiedAt: '2026-08-28' },
  },
  {
    id: 'R-GILD-02',
    title: 'Spells are never gilded',
    statement:
      'A spell can never be gilded. There is no golden spell, no gilded spell text, and no gilded magnitude '
      + 'for a spell — the whole gilding aspect is INAPPLICABLE to the spell family, not merely unmeasured. '
      + 'Any probe, contract or report that touches a spell\'s gilding must record it as skipped with that '
      + 'reason rather than leaving it in the unresolved pool.',
    domain: 'gilding',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'decisions.json q-conv-family-spellCast (REVISE, 2026-08-28)',
      quote: 'spells cannot be gilded',
    }],
    currentBehaviour:
      'The engine already agrees: checkTriples (packages/sim/src/reducer.ts) skips `spell` and `ruby` defs, so '
      + 'no three copies ever combine into a golden one. The ruling is now encoded — every spell contract '
      + 'states gildedDelta \'not-applicable\', the schema validator rejects any other claim on a spell (and '
      + 'rejects an ABSENT claim, which would read as unprobed), the case planner emits a typed '
      + '\'gild-not-applicable\' skip carrying the reason, and the text lane alarms if a spell ever grows an '
      + 'authored gilded body.',
    enforcement: { kind: 'oracle', refs: ['gildingKinds'], lastVerifiedAt: '2026-08-28' },
  },
  {
    id: 'R-GILD-03',
    title: 'A triple consumes BOARD copies first; only the shortfall comes from the hand',
    statement:
      'When a Gild combines copies of a minion, the copies on the board are used first (left-most first), and '
      + 'only as many hand copies as are still needed are taken (the newest first). Any surplus copy stays where '
      + 'it was. Two copies on the board plus an effect that gives two copies to the hand: both board copies and '
      + 'one new copy combine, the golden goes to the hand as usual, and the other new copy stays in hand as a '
      + 'plain copy. The Gilded minion\'s stats follow R-GILD-STATS-01 (every copy\'s stat changes, summed). Applies '
      + 'to every triple route: buy, Discover, copy-to-hand effects, hero powers, a played or summoned copy, and '
      + 'the shop-open check that catches End-of-Turn and combat carry-back grants.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner rule 2026-09-25 (triple board-first)',
        quote: 'the minions on board should be used first and foremeost for triples',
      },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts pullCopies (the one consumption point, reached via checkTriples)' },
    ],
    currentBehaviour: 'Conforms as of 2026-09-25 (was hand first).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/tripleBoardFirst.test.ts'], lastVerifiedAt: '2026-09-25' },
  },
  {
    id: 'R-SOT-GILD-01',
    title: 'A triple made at Start of Turn plays once the Shop is in front of you, after the Runeforge on a rune turn',
    statement:
      'When a Start of Turn effect completes a triple (a rune or quest grant, a hero power), the gild (the copies '
      + 'throwing their trails into the golden card, and the triple sound) plays only once the return-to-shop '
      + 'transition has finished, the Start of Turn beats have played, and no offer covers the Shop. On a '
      + 'Runeforge turn it waits until the rune is picked and has reached the rack (likewise a Discover, quest, '
      + 'power or Ancient offer, a scout, or a Choose One). Until then the golden card stays out of its row. A peeked '
      + 'offer leaves the Shop in view, so the gild plays. Presentation only: the triple resolves with the turn '
      + 'setup exactly as before.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Bug Board c49f912b (player report relayed by the owner, 2026-10-24)',
        quote: 'when a unit is tripled at the start of turn, it happens while the return to shop transition is happening. this should wait until you return to shop. if it is on a rune select turn, it should wait until the rune is selected',
      },
      { kind: 'code', ref: 'packages/ui/src/turnStartGild.ts (gildMustWait, shopOfferCovering, heldGildMayPlay); packages/ui/src/Recruit.tsx (the gild parked during render, the golden held out of the hand and board rows, the release); packages/ui/src/store.ts actionSfx (silent for a parked resolveCombat triple)' },
    ],
    currentBehaviour:
      'Conforms (2026-10-24). Was: the gild trail and the triple sound fired in the resolveCombat commit, under the '
      + 'return curtain, and the golden sat in the hand at the reveal and under the Runeforge.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/turnStartGild.test.ts'], lastVerifiedAt: '2026-10-24' },
  },
  {
    id: 'R-GILD-SUM-01',
    title: 'A Gilded improver is the sum of its two best copies, never a doubling of what they earned',
    statement:
      'When copies of a card that improves itself (Kennelmaster, Trophy Stalker, Beardsley, Vicious, Alchemist Brisbane) '
      + 'triple into a Gilded copy, the Gilded copy starts at the SUM of the current values of its two highest copies: a +16 and '
      + 'a +10 Kennelmaster gild into +26, two fresh copies into the printed Gilded +2. From then on each improvement adds the '
      + 'Gilded step (+2 per Avenge on Kennelmaster since its 2026-11-14 rework). The earned value is never doubled. Combat pays exactly the printed '
      + 'number, on both sides.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner ruling 2026-10-25 (Gilded Kennelmaster after two Avenge improvements)',
        quote: 'it should be at the sum of the 2 highest buff values. so if you had a +16 and a +10 and gilded it, it should be at +26.',
      },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts combineIntoGolden (GOLD_SCALED_ACCRUAL_CARDS half-sum branch); packages/sim/src/recruit.ts GOLD_SCALED_ACCRUAL_CARDS; packages/core/src/effects/arena.ts scBeastAura + buffOnSummon (Kennelmaster since 2026-11-14)' },
    ],
    currentBehaviour:
      'Superseded — 2026-12-01 by R-GILD-SUM-02 (owner: Battlegrounds logic, every copy\'s growth summed, not the two '
      + 'highest). The two-copy example (+16 and +10 -> +26) still holds; a third grown copy now adds its growth too. '
      + 'History: conformed from 2026-10-25. Was: the triple stored base + both accruals and the x2 golden read doubled all of it '
      + '(a +6 Kennelmaster gilded with a fresh one read +16; even a fresh triple read +8 against the printed +4); the '
      + 'universal-branch improvers doubled the summed accruals. Pack Leader, Den Mother and Hunter keep their "highest copy" '
      + 'merge pending an owner call.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/gildedImproveSum1025.test.ts'], lastVerifiedAt: '2026-10-25' },
  },
  {
    id: 'R-SALESMAN-01',
    title: 'A lone Golden minion is "exactly one copy" for a count of the minions you control',
    statement:
      'An effect that counts how many copies of a minion you control (Traveling Salesman: "Discover a minion you control '
      + 'exactly one copy of") counts the minions on the board, one each, Golden or not. A single Golden minion is exactly '
      + 'one copy and qualifies; a Golden beside a plain copy of the same minion is two and does not.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner report, 2026-11-13 (Traveling Salesman sold beside a lone Golden Soul Defiler and a lone Golden Chipper)',
        quote: 'travelling salesman doesnt seemto be working as intended - he was sold with this on board, and only lastlight and legion commander showed up when theres only one soul defiler and one chipper',
      },
      { kind: 'code', ref: 'fix/salesman-counts-golden: packages/sim/src/recruit.ts onSellDiscoverSingleton' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-13. Was: a Golden body weighed as three copies, so a lone Golden was never offered.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/runeMinionsAug20.test.ts'], lastVerifiedAt: '2026-11-13' },
  },
  {
    id: 'R-GILD-PROGRESS-01',
    title: 'A Gilded minion starts at the furthest progress of the copies that combined',
    statement:
      'When copies combine into a Gilded minion (three copies, or two under Midas Touch, Twin Gilding or Gilded Shortcut; '
      + 'board and hand copies alike), every per-instance progress tracker on the Gilded minion starts at the FURTHEST progress '
      + 'among the copies: the highest count, never the sum and never zero. A Billings at 9/10, 3/10 and 0/10 Gold spent gilds '
      + 'to 9/10. This covers every meter a minion carries: Gold spent, cards bought, cards played, minions sold, spells and '
      + 'Rubies cast, Shouts, Orbits, Refreshes, Spirits played and the End of Turn cadences. A carried count always sits below '
      + 'its threshold, so combining never pays the effect out and the next step pays it exactly once. A gild in place (a hero '
      + 'power, a spell, a Start of Combat gild) keeps the same minion and so keeps its counts. Accumulated values (improved '
      + 'buffs, welds) keep their own merge rulings (R-AVWIN-05, R-GILD-SUM-02).',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner report, 2026-11-18 (a Billings one Gold from paying out reset when Gilded)',
        quote: 'minions that track anything like spend etc should not reset when gilded. aka a Billings at 9/10 when gilded should be at the furthest progress of the cards that tripled.',
      },
      { kind: 'code', ref: 'fix/gild-keeps-progress: packages/sim/src/gildProgress.ts gildProgressCarry (the one helper); packages/sim/src/reducer.ts combineIntoGolden' },
    ],
    currentBehaviour:
      'Conforms from 2026-11-18. Was: the combine carried spell progress, ascend progress, the Pummel tally and the End of Turn '
      + 'cadence, and minted every other meter unset (Gold spent, cards bought and played, sales, casts, Shouts, Orbits, '
      + 'Refreshes, Spirits played all restarted at 0). Left for an owner call: per-turn latches and the accumulated values '
      + 'that still restart on a triple (Ritualist, Trail Forager, Sunmane Herald, the Attachment count), and the Flowing Monk '
      + 'countdown, which starts fresh by its 2026-07-03 ruling.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/gildKeepsProgress1118.test.ts'], lastVerifiedAt: '2026-11-18' },
  },
  // ── Cascades, 2026-11-29: a Gilded Quest minion, and the card that can't be Gilded ──
  {
    id: "R-MINIONQUEST-GILD-01",
    title: "A Gilded Quest minion keeps the highest unfinished progress of its three copies and doubles numeric Rewards; a card Reward is one Gilded copy",
    statement: "Three copies of a Quest minion combine into a Gilded one whose progress is the highest of the copies still unfinished. A copy that already completed is skipped, and a copy that never stood on the board counts as 0. Only if all three had completed is the Gilded one complete until its Quest resets at the next Start of Turn (R-MINIONQUEST-RESET-01, since 2026-12-19). The goal count does not change. A Gilded Quest minion doubles its Reward's numbers: two Discovers, twice the max Gold, twice the Shop buff, two Triple Rewards. A card Reward is the exception: a Gilded Quest minion gives ONE Gilded copy of the card, not two plain copies. An evolve is the same for a Gilded copy.",
    domain: "gilding",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-11-29 and 2026-11-30 (answering the listed assumptions: progress counts only while the minion is on your board; a reward that cannot resolve mid-combat waits for the next Shop; evolve keeps stats and happens mid-combat; a Gilded Quest minion takes the highest progress of its three copies and doubles numeric rewards; a Gilded one whose reward is a card gives one Gilded copy)", quote: "Assumptions look good. Gilded hibernstor would grant a gilded griff though" },
      { kind: "owner-chat", ref: "Discord screenshot, 2026-12-25 (Mike: one Chelsea Grin was complete, the other 1 away, and the Gilded one read complete; \"gilding it should def bring it to the state of the next incomplete riight?\")", quote: "Yeah I think so" },
      { kind: "code", ref: "packages/sim/src/minionQuest.ts minionQuestGildCarry, settleMinionQuests" },
    ],
    currentBehaviour: "Conforms since 2026-12-25. Before, one completed copy made the Gilded one complete, so progress on another copy was lost.",
    example: "Three Hibernators at 1/6, 4/6 and complete combine: the Gilded Hibernator reads 4/6. Its sixth Beast gives one Gilded Griff.",
    contentIds: ["b2_hibernator", "b2_griff"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/minionQuest.test.ts", "packages/sim/src/cascadesBeasts.test.ts"], lastVerifiedAt: "2026-12-25" },
  },
  {
    id: "R-NOGILD-01",
    title: "A card that says it can't be Gilded is never Gilded, by any path",
    statement: "A card marked \"This card can't be Gilded\" (Triple Seeker) is never Gilded by anything. Three copies do not combine. No Shop or combat effect Gilds it. No reward hands out a Gilded copy of it. No Gilded Discover offers it. A fight never brings a Gilded flag home onto it. Every place a card becomes Gilded asks one guard first, in both phases.",
    domain: "gilding",
    status: "approved",
    evidence: [
      { kind: "card-text", ref: "n2_tripleseeker", quote: "(This card can't be Gilded.)" },
      { kind: "fix-pr", ref: "feat/outskirts-32 commit 325b31790 (one Gild guard): Triple Seeker was skipped by triples, Gildmaster, gildMinion and Golden Touch, but the two Ancients settle paths, the combat Gilds, the Golden Splinter grant, a Gilded token summon and a Gilded Discover pool wrote the flag on their own" },
      { kind: "code", ref: "packages/core/src/gild.ts canBeGilded; packages/sim/src/recruit.ts markGilded (the one Shop write of the flag); packages/core/src/types.ts CardDef.noGild" },
    ],
    currentBehaviour: "Conforms from 2026-11-29. Triple Seeker (Cascades, not live) is the only card marked so. The test lists every file that writes the Gilded flag from the source, so a new write fails until it is listed and guarded.",
    contentIds: ["n2_tripleseeker"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/gildEntryPoints.test.ts", "packages/sim/src/cascadesNeutrals.test.ts"], lastVerifiedAt: "2026-11-29" },
  },
  // ── 2026-12-01: a Gilded minion's stats follow Battlegrounds ──
  {
    id: 'R-GILD-STATS-01',
    title: 'A Gilded minion gets its base Gilded stats plus the stat changes of every copy that combined (Battlegrounds)',
    statement:
      'When copies combine into a Gilded minion (three copies, or two under Midas Touch, Twin Gilding or Gilded Shortcut; '
      + 'board and hand copies alike), its stats are its base Gilded stats (double the printed base) plus the stat changes '
      + 'of ALL the copies, added together. Attack and Health are handled separately. If the net change for a stat is '
      + 'negative it is ignored, so a Gilded minion never has less than its base Gilded stats. Three 200/200 copies of a 3/3 '
      + 'give 6/6 + 3 x 197 = 597/597; three plain 3/3s give 6/6; a -2/-2 copy, a +7/+7 copy and a plain copy give 6/6 + '
      + '5/5 = 11/11; three 3/3s shrunk to 1/1 give 6/6. Keywords from every copy carry over (temporary keywords and the '
      + 'Magnetic rule as before). The buff breakdown lists every copy\'s buffs; when the floor applies, a "Gilded minimum" '
      + 'row records the top-up so the breakdown still adds up. Rubies (stats plus their Ruby row and keyword) and every '
      + 'other carried bonus come over from ALL copies too (owner add-on 2026-12-01): banks and tallies sum (banked Imp '
      + 'stats, welded Attachments and their welds, Ritualist and Sunmane accruals, extra sell value), sets union (added '
      + 'types, next-combat grants), one-combat enchants carry (Bloodlust, Parting Cry), a banked next-combat keyword moves '
      + 'to the Gilded minion, and grafted effects keep the shared standing graft once plus every graft a copy earned. '
      + 'Improving TEXT values (Kennelmaster and family) follow the same logic through their own accrual (R-GILD-SUM-02).',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner ruling 2026-12-01 (asked what three 200/200 copies triple into; it was 400/400)',
        quote: 'It needs to follow battlegrounds logic',
      },
      {
        kind: 'owner-chat', ref: 'Owner add-on 2026-12-01, relayed by the coordinator',
        quote: 'for the gilding logic - make sure rubies and that style "carrying" buff also comes over',
      },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts goldenStatsFromCopies + gildCarriedMerge (called by combineIntoGolden, the one combine every triple route reaches)' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-01. Was: the Gilded minion was the two best copies (by total stats) stacked; the third copy\'s '
      + 'stats and buffs were discarded (three 200/200 copies of a 3/3 gave 400/400), and a copy with a net negative change '
      + 'could pull the Gilded minion below its base Gilded stats. This supersedes the "two best copies stacked" wording '
      + 'R-GILD-03 used to carry.',
    example: 'Three 200/200 copies of a 3/3 combine into a 597/597 Gilded minion.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/tripleSumsAllCopies1201.test.ts', 'packages/ui/src/gildMergeText.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-GILD-SUM-02',
    title: 'A Gilded improver pays its Gilded value plus the growth of EVERY copy that combined (Battlegrounds)',
    statement:
      'When copies of a card whose value improves (Kennelmaster, Thunderous, Groveweaver, Broodwright, Vicious, Beardsley, '
      + 'Trophy Stalker, Alchemist Brisbane, Pack Leader, Den Mother, Hunter, Rouge Rogue, Sunscale, Karthus, Crypt Drake, '
      + 'Thundeer, Muster General, Flowing Monk, Sergey and any other card that grows its own number) combine into a Gilded '
      + 'copy (three copies, or two under a Gild-at-2 rule), the Gilded copy pays its printed Gilded value PLUS the growth '
      + 'every copy had earned, added together. Earned growth is never doubled. Three Kennelmasters at +16, +10 and +4 '
      + 'gild into +2 + 15 + 9 + 3 = +29. From then on each improvement adds the Gilded step. Progress meters that count '
      + 'toward a threshold (Gold spent, cards played, spells cast) keep R-GILD-PROGRESS-01 (the furthest copy).',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat', ref: 'Owner ruling 2026-12-01, relayed by the coordinator (asked: "Text-scaling cards like Kennelmaster would need the same decision: sum all three copies\' growth instead of the best two (rule R-GILD-SUM-01). Say if you want it.")',
        quote: 'yes',
      },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts gildedAccrualMerge + FACE_VALUE_ACCRUAL_EFFECTS; packages/sim/src/reducer.ts combineIntoGolden (summonBonus, overflowBonus, hpGrantBonus)' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-01. A card that reads `(base + accrual) x golden` stores half the summed accrual so the x2 '
      + 'read pays each copy\'s growth once; a face-value accrual (Karthus, Crypt Drake, Thundeer, Muster General, Sergey) '
      + 'stores the plain sum; Flowing Monk sums every copy\'s surplus into its flat top-up. Was: the two highest copies '
      + '(R-GILD-SUM-01, the universal fallback, Karthus / Crypt Drake, Flowing Monk) or the single highest copy (Pack '
      + 'Leader, Den Mother, Hunter, Sergey); the highest-copy and universal merges also let the x2 read double the '
      + 'earned growth (Den Mother, Hunter, Pack Leader, Rouge Rogue, Sunscale). Not changed: Spirit Pup / Archmagus Guel spell progress and '
      + 'Rosey / Aspect / Leeds-style levels read off a progress meter, which keep the furthest copy (R-GILD-PROGRESS-01).',
    example: 'Three Kennelmasters at +16, +10 and +4 combine into a Gilded Kennelmaster at +29 Attack.',
    contentIds: ['kennel', 'd2_sovereign', 'b2_groveweaver', 'dm_broodwright', 'b2_florida', 'b2_beardsley', 'trophystalker', 'k_alchemist', 'packleader', 'mamabear', 'hunter', 'dm_chancellor', 'd2_sunscale', 'karthus', 'cryptdrake', 'thundeer', 'n2_muster', 'monk', 'sergeant'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/gildedImproveSum1025.test.ts', 'packages/ui/src/gildMergeText.test.ts'], lastVerifiedAt: '2026-12-01' },
  },
  {
    id: 'R-TRIPLE-LOCKED-01',
    title: 'A locked hand card never triples; it combines on the action that ends its lock',
    statement:
      'A card locked in hand (Disco Dan Setlist tier lock, the Brackus Summit Gold-spent lock, the Hourglass Reserve turn '
      + 'lock: every lock `handCardLocked` reads) is left out of the triple count and is never pulled into a triple. '
      + 'The action that ends the lock (the tier up, the Gold that reaches the target, the new turn) counts it again, and '
      + 'if it completes a triple the combine happens on that action. The shop pip that marks an offer as completing a '
      + 'triple ignores locked hand cards the same way.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ruling 2026-12-05 (asked: what should happen to locked cards in hand and triples)', quote: 'Locked cards never triple' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts checkTriples + pullCopies + unlockedTripleSweep; packages/ui/src/Recruit.tsx tripleReadyUids' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-05. Was: a locked copy counted toward a triple and was consumed by it, so the Golden reached '
      + 'the hand before the lock had opened.',
    example: 'Two Pennycats on the board and a Setlist Pennycat locked until Tier 3: nothing combines at Tier 2. The tier up to 3 combines all three.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/tripleLocked.test.ts'], lastVerifiedAt: '2026-12-05' },
  },
  {
    id: 'R-TRIPLE-FEWER-01',
    title: 'When a Gild starts to need fewer copies, the copies you already hold Gild at once',
    statement:
      'Anything that lowers how many copies a Gild needs (Disco Dan with Ancient of Bonds for his Setlist cards, Rune of '
      + 'Twin Gilding, Gilded Shortcut, a gained Midas Touch) counts the copies already on the board and in hand on that '
      + 'same action. Two unlocked copies Gild right then, with no other card needed.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report 2026-12-22', quote: 'disco dan ancient of bonds needs a triple check, it didnt proc for someone with 2 copies on board' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts fewerCopiesTripleSweep; packages/sim/src/heroes.ts gildCopiesNeeded' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-22. Was: the lower count was stored, but nothing counted again until another card arrived.',
    example: 'Two copies of a Setlist minion on the board: picking Ancient of Bonds Gilds them at once.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsDiscoDan.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-GILD-SHOP-STATS-01',
    title: 'A Gilded minion in the Shop shows exactly the stats its buy pays: its base doubled, every buff once',
    statement:
      'Gilding a minion that stands in the Shop (Golden Touch, an exact copy of a Gilded minion) doubles its printed base '
      + 'stats only. Every buff on it counts once: buffs on that Shop card, the run-wide Shop bonus, the this-turn Shop '
      + 'enchant, the per-card run buff and the tribe Auras. The Shop card shows that total, the buy pays it, and a consume '
      + 'reads it. The buff list in the inspect plus the printed base adds up to the shown stats, and a buff held back or '
      + 'counted up (the Shop mist, Start of Turn, End of Turn) moves the number by the amount the minion really gains, once: it '
      + 'never drops below the number shown before the buff. The same holds for a minion swapped into the Shop and the Starform.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner report on Eyes of Aresmar and Indy, and the follow-up that took the base-only gild to Gilded Shop offers (recorded in docs/devlog.md, "goldening doubles BASE stats only (not accrued buffs)")', quote: 'the two highest copies\' stats' },
      { kind: 'fix-pr', ref: 'PR #192: the buy, the Swap and offerBuyStats double the base only' },
      { kind: 'code', ref: 'packages/ui/src/Recruit.tsx shopView (what the Shop shows); packages/ui/src/shopStir/stirShop.ts holdStirs and holdStruck (what the mist withholds); packages/sim/src/recruit.ts offerBuyStats and buildBoughtBody (what the buy pays)' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-21. Was: PR #192 changed what the buy pays and left the Shop card showing (base + every buff) x 2, so a '
      + 'Gilded offer with buffs promised more than it sold, and its inspect list did not add up to it. The inspect list also left '
      + 'out the share of the Undead Aura a Dwarf shows under Rune of the Grim Toast, Gilded or not. The Shop mist (R-SHOP-STIR-01, '
      + '#3273) withheld twice the buff from a Gilded offer, so its number dipped below the old one before it climbed, and a swapped-in '
      + 'minion and the Starform did not count up at End of Turn, so the mist made theirs dip too. The shown stats include the live '
      + 'Undead Aura, which the buy does not bake in because the bought card shows it too. A card '
      + 'the run gave a type (Drakko, R-RUNE-35) shows that type\'s Auras in the Shop like any other card of the type. Subject 1, which '
      + 'takes no Shop buff, showed them in the Shop, Gilded or not, until 2026-12-30.',
    example: 'A Gilded 7/6 with +3/+4 on it and a +5/+6 Shop bonus shows 22/22 and is bought as 22/22 (it used to show 30/32).',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/goldenOfferStats.test.ts', 'packages/ui/src/shopStir/gildedStir.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-TRIPLE-SUMMON-01',
    title: 'A minion summoned in the Shop phase counts for a triple at once',
    statement:
      'Any minion that joins the board in the Shop phase, tokens such as Skeletons, Pups and Imps included, counts for a triple the moment the '
      + 'action that summoned it finishes, whatever summoned it: a minion Quest, a sale, an Echo, a rune, a spell or an Equipment. While a minion is '
      + 'still dying or a Shout is still being aimed, the check waits for that to finish.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-21', quote: 'make sure we check for triples for skeletons etc in shop phase too.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts arrivalTripleSweep' },
    ],
    currentBehaviour: 'Fixed 2026-12-21. A Quest reward or a sale only checked when a card reached the hand, so Chelsea Grin\'s three Skeletons stayed as three plain ones.',
    contentIds: ['s6_u_chelseagrin', 'u3_skeleton'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/tripleOnSummon.test.ts'], lastVerifiedAt: '2026-12-21' },
  },
  {
    id: 'R-MINIONQUEST-SUMMON-01',
    title: 'A Gilded Quest minion that summons, summons twice as many plain minions',
    statement:
      'When a Quest minion\'s Reward summons minions, the Gilded version summons twice as many of the same plain minions. It does not summon Gilded ones. '
      + 'Each one that has no room Overflows, and the ones that land count for a triple as usual.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-23', quote: 'gilded chelsea grin should summon 6 skeletons, not 3 gilded' },
      { kind: 'code', ref: 'packages/sim/src/minionQuest.ts REWARDS.summon' },
    ],
    currentBehaviour: 'Since 2026-12-23. Before that a Gilded Chelsea Grin summoned three Gilded Skeletons.',
    contentIds: ['s6_u_chelseagrin', 'u3_skeleton'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Undead.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-TRIPLE-HINT-DISCOVER-01',
    title: 'A Discover option that completes a triple wears the Shop\'s triple hint',
    statement:
      'When picking a Discover option would complete a triple, that option shows the same gold glow and rising arrows a Shop offer shows. '
      + 'One rule decides both: it counts the plain, unlocked copies on the board and in hand against the copies this run needs. '
      + 'An option that lands Gilded, locked, or in the Shop instead of the hand shows no hint.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-23 (screenshot: two Spear Wardens held, a third in the Discover)', quote: 'spear warden is a triple for me here - it should show that in the discover window with the same triple animation we have' },
      { kind: 'code', ref: 'packages/ui/src/tripleHint.ts; packages/ui/src/discoverEntrance/DiscoverDialog.tsx' },
    ],
    currentBehaviour: 'Since 2026-12-23. Before that only the Shop showed the hint.',
    example: 'You hold two Spear Wardens and a Discover offers a third: it glows gold with arrows, and the other two options do not.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/tripleHint.test.tsx'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-FX-TRIPLE-BRAID-01',
    title: 'The copies of a triple turn into gold lights that braid into the Gilded card, from where each one really was',
    statement:
      'When copies combine into a Gilded card, each copy is seen where it last stood (on the board, in hand, under the cursor as it is bought, or as '
      + 'the picked Discover option), turns into a gold light with a ribbon and a little vapor, and the lights wind around each other into the new card, '
      + 'which appears as they meet. No light ever starts from an empty spot in the middle of the screen: a copy that was never on screen (a summon) '
      + 'starts at the end of the warband. When one action finishes several sets, every set plays, one after another. The rows hold their places until '
      + 'the copies have left. A whoosh plays as each copy leaves and the impact lands as the card turns gold. No jagged lightning.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, with the settings of the build he chose on the page "The triple"', quote: 'ok lets lock this in' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, after trying it at 190% in the game', quote: 'raise to 205%' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, the sounds', quote: 'we have sound effects built into the original, can we use those and time them with this new effect' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, lightning', quote: 'i do not and will not like anything with those effects' },
      { kind: 'code', ref: 'packages/ui/src/gildBraid/ (braidConfig, braidDraw, braidFx, braidSound); packages/ui/src/gildTrail.ts; packages/ui/src/gildTrailSources.ts; packages/ui/src/Recruit.tsx (measureGildCopy, gildUnseenAt)' },
    ],
    currentBehaviour:
      'Since 2026-12-30. Before, a Discover pick or a summoned copy threw its trail from the middle of the screen, and a second set finished by the same '
      + 'action showed nothing. The two promises (every set plays; an unseen copy starts at the end of the warband) are assumptions the owner was told about, not his own words. '
      + 'Reduced motion skips the effect and just shows the card. The speed is 205% (gold at 0.66 s); the DEV Triple panel moves it. The Ancients still use the older gild-trail effect. The pure timing, sources and sounds are pinned; the picture was checked on film.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/gildBraid/gildBraid.test.ts', 'packages/ui/src/gildTrail.test.ts', 'packages/ui/src/gildTrailSources.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-FX-TRIPLE-FIRST-01',
    title: 'When one action finishes a triple and gives a Triple Reward, the triple plays first, then the Triple Reward forms',
    statement:
      'Whenever the same action both finishes a triple and puts a Triple Reward in the hand, from whatever source, the triple\'s own effect always plays first and the Triple Reward follows it: '
      + 'it stays out of sight until the Gilded card turns gold, 660 ms in, and forms then. With several triples in one action it waits for the last. The two never form at once.',
    domain: 'gilding',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30', quote: 'with keshi or any moment that could cause both of these animations to fire at the same time, always have the new triple animation play, followed up by this new coalesce animation' },
      { kind: 'owner-chat', ref: 'Michael, 2026-12-30, from the timing page (the Triple Reward starts as the card turns gold)', quote: 'yes 660ms works perfect for that scenario' },
      { kind: 'code', ref: 'packages/ui/src/gildBraid/braidFx.ts (braidGoldMs); packages/ui/src/Recruit.tsx (rewardAfter); packages/ui/src/cardForm/formFx.ts (formCard after)' },
    ],
    currentBehaviour:
      'Conforms from 2026-12-30 (PR 3449) for one action in the Shop. At Start of Turn a triple is held until everything else has arrived (R-SOT-GILD-01), so a Triple Reward given there would form before it. '
      + 'It follows the triple\'s speed: a faster triple brings the Triple Reward sooner.',
    example: 'Keshi buys the third copy of a minion, and that buy also fills his Crown: the three copies braid into the Gilded card, and as it turns gold the Triple Reward forms beside it.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/cardForm/cardForm.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
];
