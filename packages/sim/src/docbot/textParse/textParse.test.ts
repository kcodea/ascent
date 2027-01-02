/**
 * DOC BOT 2.0 WP E — the text-intelligence PR-gate lane.
 *
 * What this suite pins:
 *  1. §18-E exit gate — every active object classified into exactly ONE of the four buckets; a row with
 *     unresolved spans can NEVER read parsed-equivalent (§4.3/§11.1 — no unresolved parse as a clean pass).
 *  2. The unresolved-parse queue is a RATCHETED, grow-loudly backlog (cap pinned; a parser regression or
 *     new unparsed content fails here and the pin moves consciously, never silently).
 *  3. VERIFY-BEFORE-ALARM — every mismatch is registry-pinned with an investigated verdict; a NEW
 *     mismatch fails with instructions, a STALE pin fails the other way.
 *  4. Sabotage (§4.5) — a doctored parse amount, a doctored guide rule, and a doctored gilded factor are
 *     each detected; the real configuration produces none of the doctored alarms.
 *  5. Authority honesty (§6.1) — a mismatch on an APPROVED contract is a verified-text-defect finding; a
 *     mismatch on a draft is questionable-interaction, never a conviction.
 *  6. The Sitting-3 deck builder stays deterministic and inside the owner's fly-through format bar.
 *
 * Runtime: pure parsing + structural comparison — no simulate(), no reducer; well inside the PR gate.
 */
import { describe, expect, it } from 'vitest';
import { LANGUAGE_GUIDE, type LanguageGuideEntry } from '@game/rules';
import { allContracts } from '@game/rules/contracts';
import { parseObjectText } from './parser';
import { textObjectOf } from './corpus';
import { KNOWN_TEXT_MISMATCH, runTextSweep, TEXT_EXCEPTIONS } from './classify';
import { runRewriteAdvisor } from './rewriteAdvisor';
import { buildWordingQuestions, wordingCorpus } from './wordingQuestions';
import { AURA_TARGET_RE, RETIRED_SCOPE_TAIL_RE } from './lexicon';
import { IMPLEMENTED_TAXONOMY } from './types';

const CONTRACTS = allContracts();
const SWEEP = runTextSweep({ contracts: CONTRACTS });

/** The grow-loudly cap on the unresolved queue (first full run 2026-08-27: 534 of 901). Shrink freely;
 *  raising it is a conscious act that names the new unparsed content in the PR. */
// 540 → 541 on 2026-09-09: Set 3 Neutrals tranche 3 (Highway Hustler / Warband Recruiter / Equipment Charger) —
// three new texts, one of which the grammar does not yet parse.
// 541 → 556 on 2026-09-09: Set 3 Spirits tranche 1 — seventeen new Spirit texts, fifteen of which the grammar does not yet parse.
// 556 → 563 on 2026-09-09: Set 3 Spirits tranche 2 — the seven hand-summon cards.
// 563 → 565 on 2026-09-10: two objects left verified-mismatch for the unresolved queue — hero:xerox (its text was
// FIXED to "an exact copy"; like most hero powers the parser cannot fully resolve it yet) and kennel (its curated
// contract gained the Start of Combat leg the text always printed; the Aura clause is still partial). A conscious move.
// 565 → 570 on 2026-09-10 (second move): the extractor learned Choose One branches + the weld-carried Rally, so the
// nine draft-contract-gap objects (shaper, godfodder, contractimp, crestclimb, n3_splitboon, k_veinbreaker,
// k3_forkvein, n2_spellsword, betterbot) left verified-mismatch; five of them the parser cannot fully resolve yet
// (the Choose One "…, or …" shape), so they join the queue. A conscious move.
// 570 → 576 on 2026-09-10 (third move): the seven Set 3 spells arrived; six print shapes the parser cannot fully
// resolve yet (a random HAND minion, board-and-hand, "also casts on", destroy-then-get, left-most in hand,
// per-tribe-played). A conscious move.
// 576 → 577: Stellar Chorus (tranche II) — its per-spell improvement clause is unresolved; Split Decision parses.
// 577 → 582 on 2026-09-11: the eight reworked Set 3 Celestials arrived; five print shapes the parser cannot resolve
// yet ("your next Shop spell +A/+H", "a copy of the first spell you cast this turn", "the first time each turn you
// cast <named spell> on this", "after you cast your third Shop spell", "Equip <X> (N): casts N additional times").
// A conscious move.
// 582 → 55 on 2026-09-11: the histogram-driven coverage pass (docs/devlog/2026-09-11-docbot-text-parser-coverage.md)
// — mid-text trigger prefixes, the general target grammar, subject-first sentences, conditional clauses mapped onto
// the content `on` vocabulary, improvement / scaler / cadence clauses, Ruby casts, Equip, consume, stat transfers,
// cost sentences, token bodies, notes and limits. The ratchet may only SHRINK from here.
// 55 → 61 on 2026-09-12: the sixteen Set 3 Celestials of the Starform roster arrived; six print shapes the parser
// cannot resolve yet, all Starform vocabulary ("create a Starform in the Shop", "create one", "this gains all of its
// stats", "each gain half its stats", "this gains the same", "when your Starform Collapses or is Consumed, create a new
// one with half its stats" — Star Seed, Orbit Keeper, Corona Devotee, Nova Herald, Twin Star, Zenith). A conscious move.
// 61 → 63 on 2026-09-14: the owner's Celestial batch — Roundabout's "your Starform consumes the Shop" and Stardust
// Peddler's "create a Starform or give one +1/+2" are two more Starform shapes the grammar has no rule for. A conscious move.
// 63 → 67 on 2026-09-16: Set 3 batch 2 tranche C — four rune shapes the grammar has no rule for: "Equipment you do not
// activate becomes Amplified … triggers twice … Maximum 1 per Equipment", "Amplify your Equipment. Start of Turn: repeat
// this", "Your Starform has a 50% chance to also Consume Shop spells …", "Starforms count as Undead and can be Consumed by
// Undead". A conscious move.

// 67 → 73 on 2026-09-16: Set 3 rune batch 2, tranche A — six of the 24 new Spirit/Celestial runes print shapes the
// grammar has no rule for: the Traveling Festival ("a random Reveler … Your Revelers grant an additional +2/+2"), the
// Growing Chorus ("after you play a Flame, Tide and Grove Reveler … then reset this"), Falling Embers ("your Star
// Crashes give an additional +2/+2"), the Meteor Shower ("get another Star Crash"), the Astral Refrain ("copies of the
// first and third Shop spells you cast that turn") and the Dream Mirror ("give the same stats to"). A conscious move.
// 73 → 85 on 2026-09-16: Set 3 batch 2, tranche B — twelve Starform / Equipment / Undead rune shapes the grammar has
// no rule for ("Starforms you create start with +8/+8", "Consumed by your Starform grant it twice their stats", "your
// first Equipment activation each turn costs 2 less", "after every third Equipment effect you trigger", "activate its
// Equipment before selling it", "after activating 3 different Equipment, trigger them again", …). A conscious move.
// 85 → 86 on 2026-09-16: Set 3 batch 2, tranche D — Rune of the Waking Reserve's second sentence ("This does not mark
// that hand card as summoned.") is a rules clarification the grammar has no rule for. A conscious move.
// 86 → 87 on 2026-09-17: Rune of Gambling's rider ("Your Gambles grant both a spell and minion") names a card's
// PAYOUT SHAPE rather than a magnitude — no grammar rule for it. A conscious move.
// 87 → 89 on 2026-09-18: the owner's Kobold/Neutral rework handoff — Kobe's "play 3 permanent Rubies on this and
// adjacent Kobolds" (the owner's verb is PLAY, which the Ruby grammar does not read as "cast") and Arena Heckler's
// "and attack it immediately" (an out-of-turn strike; no grammar rule). A conscious move.
// 89 → 90 on 2026-09-18: Shredder (the set-3 Neutral Equipment trio) — "for every Equipment unused this turn" is a
// per-N scaler over a state the grammar has no noun for (held-but-unactivated Equipment). A conscious move.
// 90 → 91 on 2026-09-18: the owner's rune batch (Charted Skies, Astral Refrain, Festival Wages/Circuit, Dismantling,
// Quick Release, Empty Hands, Dream Mirror, Endless March, Eventide, Astral Draft) — the printed texts are the owner's
// verbatim. New unresolved riders: the Astral Refrain's "2 copies of the second one" (an ORDINAL pick — no grammar
// rule), the Festival Circuit's "Your Revelers buff Celestials" (an audience-widening rider), Quick Release's
// "(Doesn't discount its own Equipment)" (an exclusion parenthetical) and Empty Hands' "and is Amplified permanently";
// Charted Skies, Festival Wages, Eventide and the Endless March now parse fully, so the queue nets +1. A conscious move.
// 91 → 90 on 2026-09-23: the em-dash sweep (owner style rule 2026-09-21) rewrote 20 live card texts as short
// sentences and taught the grammar the sentence forms (NOTES for the Engraved / All-types / copy-exact / refresh-
// spells glosses, "Start of Combat (Bleed):", "Choose One.", ", up to N hits a combat"). Moe's "That shop has a
// guaranteed Attachment (costs 2)" is a note now, so Moe parses fully and the queue nets -1. Nothing regressed.
// 90 → 88 on 2026-09-24: the Kobold/Celestial/Dwarf batch. The sentence splitter keeps a parenthetical that holds
// its own full stop ("(Once per combat.)", "(Max 5 per combat.)") as ONE sentence instead of stranding a ")", and
// "with (double) this minion's Rubies" (the new Gemheart Golem wording) is a tolerated tail; Maestro Lux, Han
// Gover, Kurse, Carver and Porkbelly parse fully, and two older ".)" texts stop stranding a ")". Nothing regressed.
// 88 → 93 on 2026-09-24: the owner's Ruby batch. The owner's verbatim texts leave five riders the grammar has no
// rule for: Splintered Ruby's "it bounces once", Dark Ruby's "it consumes the highest Health minion in the Shop as
// Rubies", Shardluck's "Play 3 Rubies on your Kobolds" (PLAY, not cast, and a random-per-Ruby spread), Geode
// Guardian's trailing "and Taunt" on the Golem, and Rune of Resonance's "cast twice from hand". A conscious move.
// 2026-09-24 (kobold/dwarf batch): 88 → 89, CONSCIOUSLY — Goldilox's "Gains 2x while in hand." is a new
// location-multiplier clause the grammar has no rule for yet (its "When you cast a Shop spell, gain +3/+2" half
// parses). Gemsmith and Double Dealer left via the archive; Striker's new repeat text parses fully.
// Both batches together: 88 + 5 (Ruby) + 1 (Goldilox) = 94.
// 2026-09-24 (beast/dragon batch): 94 → 95, CONSCIOUSLY. The keyword lexicon learned the owner's name for V
// ("Execute", Venomous kept as the alternate), so Raven's and Tort's "give another Beast Execute" parse fully, as do
// Wolvie's "give a Beast +2/+4 and Rise", Flo Rida, Humphry and Grim. One new clause the grammar has no rule for
// yet: Beev's "give it and this +2/+2" (the attacker + self pronoun pair). Dunkey, Moira, Moonhowl Mentor and
// Embercrest left via the archive.
// 2026-09-25 (Set 3 rune batch 3): 95 → 97, CONSCIOUSLY. Eight of the eleven new runes parse fully; three clauses have
// no grammar rule yet: Rune of Echoing Kobolds' quoted granted Echo ('Give your Kobolds "Echo: get a Ruby."'), Rune of
// Body Counting's friendly-death count trigger ("When 8 friendly minions die,") and Rune of Sold Choices' "when sold
// as well" re-trigger. Rune of Resonance's reordered text now parses fully (it was one of the Ruby batch's five).
// 2026-09-27 (Set 3 rune design pass, tranche 1): 97 → 101, CONSCIOUSLY. Four of the eight Undead runes carry a clause
// the grammar has no rule for yet: Rune of the Gravedigger's "After you destroy a friendly minion in the Shop," trigger,
// Rune of the Wake's "Whenever a friendly Undead triggers its Echo," trigger, Rune of the Open Grave's "before it
// dies." timing tail, and Rune of the Soul Furnace's derived-Aura sentence. The other four parse fully.
// 2026-09-27 (Set 3 rune design pass, tranche 2): 101 → 108, CONSCIOUSLY. All seven Celestial runes carry a clause the
// grammar has no rule for yet: the tribe-filtered Shout trigger ("After a friendly Celestial triggers its Shout," —
// the Heralding Star, the Starsong), the tribe-filtered Echo trigger (the Guiding Star), the Starform triggers ("When
// your Starform leaves the Shop," — the Afterglow; "When your Starform Consumes a minion," — Gravity), Scattered
// Light's "it Collapses instead." replacement and Stellar Echoes' quoted granted Echo. +1 → 109 the same day: the
// Meteor Storm's (the owner's Event Horizon replacement) "cast it again on a different friendly Celestial".
// 2026-09-27 (Set 3 rune design pass, tranche 3): 109 → 112, CONSCIOUSLY. Call and Answer's "After a friendly Spirit
// triggers a Shout or Rally," trigger, the Anvil's "it also gains that much Health." mirror, and the Encore's
// "also gives its bonus to the left-most minion in your hand" relay. The other four parse fully.
// 2026-09-27 (Set 3 rune design pass, tranche 4): 112 → 115, CONSCIOUSLY. The Gem Crypt's "Friendly minions that Rise
// keep their Rubies.", the Grim Toast's "Your Dwarves also get your Undead Aura." and the Keepsake Gem's "Your Rubies
// also cast on the left-most minion in your hand." (three rule-shaped texts). The other five parse fully.
// 2026-09-27 (Set 3 rune design pass, tranche 5): 115 → 117, CONSCIOUSLY. Unity's "While you control all 5 minion
// types, your minions count as every type." and the Heavy Hand's "Damage your minions deal counts double toward
// Pummel." (two rule-shaped texts). The Set 3 Menagerie parses fully.
// 2026-10-03 (Rune of Drakko): 117 → 118, CONSCIOUSLY. "Get a Drakko. Drakko is a Dragon and a Spirit this game."
// is a rule-shaped text (a run-wide type override) the grammar does not parse.
// 2026-10-07 (the Dragon rune batch): 118 → 119, CONSCIOUSLY. Rune of the Wise Armory's "Equip Spell Generator (2): give
// your spells +1/+1 and get a random spell that gives stats." (the owner's wording; the grammar has no rule for a random
// spell filtered by "that gives stats"). The other five runes and the Firebird parse fully.
// 2026-10-07 (the Beast rune batch): no cap move. Rune of the Sunpony's "When a Beast attacks, give all of your Beasts
// +1 Attack and this Rune's effect." does not parse (no rule for granting "this Rune's effect"), taking the live count
// 115 → 116, but the same day's balance-batch archives had already brought it under the 119 cap. Rune of Actioned Beasts
// and Rune of the Gator's Bite parse fully.
// 2026-10-10 merge of the four owner balance batches: 120. The Demon/Dwarf/Beast batch adds two texts the grammar has no
// rule for yet, Doubletap Brewer's Shop Tier condition ("Get another if you are Shop Tier 5+") and Soul Defiler's two-spell cast
// ("cast Staff of Guel and Picnic"), against the archives that brought it down; pin moved consciously, under the ceiling.
// 2026-10-10 owner spell batch: 120 → 122, CONSCIOUSLY. Perfect Vision's Shop Tier condition ("Set it to 50/50 if you're
// Shop Tier 6") and Strange Revision's new tier-up transform ("into a random minion of the tier above it. It keeps its
// stats.") have no grammar rule yet; the archives (Turnabout, Ruby Excavation) were parsed, so they did not offset it.
// 2026-10-13 (Vaultkeeper + Alchemist Brisbane reworks): 122 -> 123, CONSCIOUSLY. Two owner texts carry a self-improve
// clause the grammar has no rule for yet: Vaultkeeper's "Play 3 Dragons or Dwarves to improve this." and Brisbane's
// "Spend 30 Gold to improve this." behind a three-trigger header ("Shout, Echo and Rally:"). Both rows are unresolved
// now; the net move is +1.
// 2026-10-13 (owner Set 3 batch): 123 -> 124, CONSCIOUSLY. Three new texts have no grammar rule yet: Indy's roll
// counter ("When you roll 5 times, add a Golden Monkey to the Shop."), Amplification Agnus's Equipment aura ("All
// Equipment is Amplified.") and Solburn's Sell-Collapse ("Sell: Collapse your Starform."). The six archives offset
// two of them; the net move is +1.
// 2026-10-13 (the Set 4 scaffold): 124 -> 130, CONSCIOUSLY (rebased onto the owner Set 3 batch). Six new texts the grammar has no rule for yet: the
// "Whisper:" header (on Galas and on Tolan, whose gilded "Improve this twice."
// is also new), the Whisper tokens' "until your next turn." duration tail (Tome, Runebind), and the friendly-tribe
// damage-taken watcher ("When your Beasts take damage" on Apua, "When a friendly Beast takes damage" on Alan).
// Hawg and Eatah parse fully.
// 2026-10-14 (the Set 3 Dragon batch): 130 -> 132, CONSCIOUSLY. Five new cards (Whaloo, Falx + its Whisper Ripple,
// Queen Morro, Shush); two of their texts have no grammar rule yet (an ally-attack Whisper cast with a per-combat cap,
// and a combat cast-count aura).
// 2026-10-15 (Set 3 Dragon batch 2): 132 -> 136, CONSCIOUSLY. Eleven new cards (eight Dragons, the Drake Pup token,
// Well of Dragons, Seed); four of their texts have no grammar rule yet (new phrasings: a per-turn Whisper keep, a capped
// attack immunity, a quoted granted Echo).
// 2026-10-15 (owner additions on #2097: Bait Brood, Hatcher, Whispwarder + three Whispers): 136 -> 141, CONSCIOUSLY
// (new phrasings: a keyword granted with stats until your next turn, a tier that climbs every turn, a placeholder-named Whisper).
// 2026-10-21 (Set 3 Sell Dwarves): 141 -> 142, CONSCIOUSLY. Two new texts have no grammar rule yet: Leeds' sale-driven
// improve ("Improves when you Sell 4 minions.") and Valyou's every-N-triggers Gold tail ("Every 4 triggers also grants 2
// Gold."); Sailsey and Mariet parse. The same PR capitalised Sell as a keyword (R-TEXT-SELL-CAPS-01) and grew
// the sell grammar to read "Sells for" / "Sell for" / "you Sell" in either case, so no existing text regressed.
// 2026-10-21 (Set 3 Dragon runes, Basic): 142 -> 145, CONSCIOUSLY. Three new rune texts have no grammar rule yet (the
// distinct-Whispers-from-hand Gold meter, the Whisper-count spell-power improve, the first-Echo-Dragon Attack gift).
// 2026-10-21 (Set 3 Dragon runes, Epic A): 145 -> 148, CONSCIOUSLY (on top of Basic's +3). Seven new runes; three texts have no grammar rule
// yet: Growing Inferno ("Dragon attacks in combat cast Growth."), the Runebound Brood ("cast Runebind on themselves")
// and Runic Transposition ("also give it that much Attack"). War Council, Secret Exchange, Unbroken Scales and the
// Wyrm's Hoard parse.
// 2026-10-21 (Set 3 Dragon Epic runes B: Lasting Words, Twin Tongues, the Opened Vault, Bequeathed Secrets): 148 -> 152,
// CONSCIOUSLY (on top of Basic's and Epic A's +3 each). All four are Whisper-lifecycle rules (a from-hand cast made permanent, a cast copied onto another Dragon, an
// Equipment activation arming a double cast, a sale handing on Whisper stats) that no grammar rule reads yet.
// 2026-10-22 (Set 3 Kobold pool call): 152 -> 153, CONSCIOUSLY. Shardluck came back from the archive and its Choose One
// ("Play 3 Rubies on your Kobolds or cast Veinstorm 3 times") has no grammar rule yet. Delver, Cavern Fiend and the
// reworked Dealski parse.
// 2026-10-22 (Set 3 Kobolds: Boy Scout, Gramps, Zapdash, Frack Attack, Rosey): 153 -> 155, CONSCIOUSLY (on top of the pool call's +1). Two texts have no
// grammar rule yet: Boy Scout's "Gain 2 free Refreshes." and Frack Attack's "Repeat after 3 friendly attacks." Gramps and
// Zapdash parse; Rosey parses but is pinned in KNOWN_TEXT_MISMATCH ("When you cast a Ruby" reads as `spellCast`).
// 2026-10-23 (Set 3 T7: Vellum, Ending): 155 -> 156, CONSCIOUSLY. Ending's owner-verbatim "When you Overflow a minion, give
// your Undead Aura +4 Health." has no grammar rule yet (the trigger phrase and the Aura target). Vellum's Equip parses.
// 2026-10-30 (Duos-only cards: Hitchhiker, Brian's Pal, Richmond, Handout, Share the Wealth): 156 -> 161, CONSCIOUSLY. The
// Duos vocabulary ("your team", "your teammate", "Pass", "passes a card") has no grammar rule yet; the behaviour is pinned by
// packages/sim/src/duosCards.test.ts.
// 2026-10-30 (Duos cards batch A, 12 cards): 161 -> 172, CONSCIOUSLY. The same Duos vocabulary ("your teammate", "pass a card",
// "your team's Shops") plus Salandaman's Spear Warden tally line; the behaviour is pinned by
// packages/sim/src/duosCardsBatchA.test.ts.
// 2026-10-30 (Duos-only runes: Spell Theory, Teammate Synergy, Playing Catch, Shoutful Bounty, Echoing Results, Salesman
// of the Year; R-DUOS-RUNES-01): 172 -> 178, CONSCIOUSLY. The same Duos vocabulary ("your teammate", "Pass", "as a team");
// the behaviour is pinned by packages/sim/src/duosRunes.test.ts.
// 2026-10-30 (Duos cards: Disco, Matchmaker, CueBee and its Pass Whisper): 178 -> 182, CONSCIOUSLY. Same Duos vocabulary
// ("your teammate", "Pass"); pinned by packages/sim/src/duosCardsDiscoverPass.test.ts.
// 2026-11-01 (Duos batch 2: Double Down, Upgrade Assist, Hand-Me-Downs, Buddy System, Gild Pact, Pep Talk; Teammate Synergy reworded):
// 182 -> 188, CONSCIOUSLY. The same teammate vocabulary; pinned by packages/sim/src/duosBatch2.test.ts.
// 2026-11-04 (Priestess, Passaria): 188 -> 189, CONSCIOUSLY. The same "Pass" vocabulary; pinned by packages/sim/src/heroPriestess.test.ts.
// 2026-11-13 (Set 2 rune batch, Basic neutral): 189 -> 197, CONSCIOUSLY. Nine new rune texts (carry-over Gold, lost-combat pay, extra Discover options, side-wide Pummel, Gild / upgrade / every-4th-buy triggers); pinned by packages/sim/src/set2RunesBasicNeutral.test.ts.
// 2026-11-13 (Set 2 Epic neutral runes): 189 -> 194, CONSCIOUSLY. Five new rune texts the grammar does not parse yet
// (Top Shelf's per-Refresh offer, Wholesale's price, Grudge's lost-combat Discover, Bastion's Ward re-form, Mirror Sheen's
// Ward-loss damage); pinned by packages/sim/src/set2RunesEpicNeutral.test.ts.
// 2026-11-13 (Set 2 Epic tribal runes: Big Spender, Royal Treasury, Feral Return, Pack Tactics, Blood Frenzy, Hellfire, Wildfire,
// Elder's Voice, Vein Finder, Gem Rain): 189 -> 196, CONSCIOUSLY. Seven rune texts the grammar cannot read ("count each Gold
// twice", "Beasts that Rise", "when that Beast is attacked", "dies to damage that is not an attack", "also triggers at Start
// of Combat" and kin); the behaviour is pinned by packages/sim/src/set2EpicTribalRunes1112.test.ts.
// COMBINED 2026-11-13 (all four Set 2 rune slices merged, forty rune texts): 189 -> 217, CONSCIOUSLY; +1 -> 218 for the
// owner's Shop Madness ("Your Shop always has 6 minions." is a row rule the grammar does not read); +1 -> 219 for
// Golden Monkey ("replace a minion in your Shop" is a swap the grammar does not read). The slice pins
// summed to 209; the merged pool measures 217 (the Basic tribal slice's texts count here too). Pinned per rune by
// packages/sim/src/set2Runes*.test.ts, set2EpicTribalRunes1112.test.ts and set2RunesCombined.test.ts.
// 2026-11-13 (Hellfire / Wildfire rework, owner rulings): 219 -> 220, CONSCIOUSLY. Hellfire's "This counts as Demon damage."
// and Wildfire's "deal that enemy's Attack as damage to a random enemy minion" are not read by the grammar; pinned by
// packages/sim/src/set2EpicTribalRunes1112.test.ts.
// 2026-11-13 (owner designs Gold for Grub, End of Quarter, Drunk Shopkeeper): 220 -> 222, CONSCIOUSLY. Two of the three
// texts are not read by the grammar (a random Demon eating a Shop minion on a Gold meter; a per-card price chance);
// pinned by packages/sim/src/set2ShopRunesGrubQuarterDrunk.test.ts.
// 2026-11-14 (owner design Sequencing, Set 2 Epic): 222 -> 223, CONSCIOUSLY. "3 different spells, a copy of the first"
// is a distinct-id sequence the grammar does not read; pinned by packages/sim/src/runeSequencing.test.ts.
// 2026-11-23 (Set 3 Undead new-concept runes): 223 -> 229, CONSCIOUSLY. Shallow Graves (a first-buy-per-turn keyword grant),
// Grave Tithe (a per-combat Rise count paying Gold), Rank and File (a named-card keyword graft), Second Burial ("already Rose"),
// Night Watch ("double its bonus") and Requiem (an Aura-rise trigger with a per-turn cap) have no grammar shape yet.
// 2026-11-23 (Set 3 new hybrid runes Gem Whispers, Brewed Whispers, Haunted Hand): 223 -> 224, CONSCIOUSLY. One of the three
// new texts is not fully read by the grammar; the behaviour is pinned by packages/sim/src/set3HybridRunes1123.test.ts and
// packages/core/src/combat/set3HybridRunes1123.test.ts.
// 2026-11-23 (owner Set 3 rune review): 223 -> 224, CONSCIOUSLY. Top Shelf's new top-Tier clause ("At your top Tier, your 2
// right-most offers are always that Tier") or Summit's fixed turns is a clause the grammar does not read yet.
// 2026-11-23 (Set 3 new-concept Spirit runes, owner review board): 231 -> 233, CONSCIOUSLY. Bonfire ("Your Reveler
// bonuses also apply to the minions in your hand") widens another card's audience and Deep Slumber ("gain double stats
// from every source") is a hand-gain multiplier; the grammar reads neither. Pinned by packages/sim/src/set3NewRunesSpirits.test.ts,
// packages/sim/src/deepSlumber.test.ts and packages/core/src/combat/set3NewRunesSpirits.test.ts.
// 2026-11-23 (six Set 2 Epic runes + the Spellmaiden token): 224 -> 229, CONSCIOUSLY. Their rules (a Gold threshold
// changed on another card, "no Triple Reward when played", a widened Ruby target, the first 3 targeted spells casting
// twice, spell power multiplied on sale) are engine hooks or modifiers the clause grammar does not read.
// 2026-11-23 (Huntsman): 238 -> 239, CONSCIOUSLY. "When any minion dies" (either side) has no trigger word in the grammar;
// the behaviour is pinned by packages/sim/src/wizenedRunes1123.test.ts. Furlboggen's "cast on this" grew the grammar instead.
// 2026-11-25 (Reflektion): 239 -> 240, CONSCIOUSLY. "it bounces once" has no verb in the grammar (the bounce is a hop, not a cast);
// R-REFLEKTION-01 and reflektion.test.ts hold it.
// 2026-11-29 (owner card notes, every set): 240 -> 242, CONSCIOUSLY. Grim's "Improves with Spell Power." is a modifier sentence with
// no verb in the grammar, and Runic Beetle's second branch grants a quoted ability ("give a friendly Beast Echo: summon a T-Rex
// Baby with Taunt"), which the clause grammar reads as a second trigger. Both are held by packages/sim/src/cascadesRoster.test.ts
// (and Grim's printed number by packages/ui/src/grimSpellPowerText.test.ts).
// 2026-11-29 (Cascades Beasts): 242 -> 248, CONSCIOUSLY. The sweep already read 243 on feat/outskirts-32 before this batch
// (one over the pin). The five added here: the three Quest minions (b2_hibernator, b2_packmother, b2_silverback: the Quest
// keyword's "Quest: ... Reward: ..." lines have no grammar yet), b2_beastmaster ("Discover a Tier 6 Beast": an exact-tier
// Discover behind an Equip header) and rune_griffs_nest ("Griff can be summoned twice per combat": a cap on a named card).
// All five are held by packages/sim/src/cascadesBeasts.test.ts.
// 2026-11-29 (Cascades, the other three batches, raised ONCE at integration): 248 -> 275, CONSCIOUSLY. The 27 added:
//  - 12 Quest minions and one Quest form, 13 objects ("Quest: ... Reward: ..." has no grammar yet): d2_flashover, d2_towncrier, dm_moshmellows,
//    dm_smallprint, dm_sparky, dw_goldminer, dw_piggy, dw_youngthane, k_rookieminer, n2_stopwatch, n2_timecapsule,
//    n2_tripleseeker, plus d2_flashover_lit (the form Flashover becomes: "gains that much Attack", a mirrored amount).
//  - 8 minions with a bespoke clause: d2_spark ("on a random friendly Dragon"), dm_backdraft and dm_hellfiretyrant (a
//    Demon damaging / a Demon taking damage as the trigger), k_gembastion ("again the next time a Ruby is cast on it"),
//    k_gemgambler ("roll a die"), k_hothands ("Every 4th Ruby you cast from your hand"), k_lapidary (Rubies in hand become
//    Special Rubies), n2_grandarchitect (Equipment uses per turn and cost).
//  - 5 runes: rune_bounty_board ("When you complete a Quest"), rune_loose_change and rune_sleight_of_hand ("Every Nth
//    Ruby you cast from your hand"), rune_pawn_ticket (a sell-value rider), rune_tool_belt (Equipment uses per turn).
//  - 1 spell: sp_tuneup (refresh an Equipment charge, next use costs less).
// Held by packages/sim/src/cascadesDemonsDragons.test.ts, cascadesDwarvesKobolds.test.ts and
// cascadesNeutrals.test.ts. 275 of 1330 objects is 20.7%, under the 35% hard ceiling below.
// 275 -> 276 (planner balance 2026-12-01): Great Pot's new sentence "This spell gains double spell power benefits." (the
// `spellPowerMult` param, R-SPELLPOWER-MULT-01) has no grammar yet; pinned by packages/sim/src/spellPowerAudit.test.ts. The
// two archived spells left the corpus (1328 objects): 276 of 1328 is 20.8%.
// 276 -> 277 (owner ruling 2026-12-03, R-VOSS-ARMED-01): Bellringer Voss's new armed text ("if armed, ... then disarm.
// If not, arm.") has no grammar yet; pinned by packages/sim/src/vossArmed.test.ts. 277 of 1328 is 20.9%.
// 277 -> 280 (the owner's follow-up ruling, 2026-12-03): the same armed text on Frontdrake, Money Maker and Stonehorn
// Archivist; pinned by packages/sim/src/vossArmed.test.ts. 280 of 1328 is 21.1%.
// 280 -> 281 (owner 2026-12-03, Rossler): his power The Light ("Start of turn 4: Choose One ...") has no grammar yet;
// pinned by packages/sim/src/heroRossler.test.ts.
// 281 -> 282 (owner 2026-12-03, R-EVOLVE-TEXT-01): dw_vaultguard's Reward no longer restates Vault Lord's Gold-spent
// sentence (it now reads "Reward: Evolve into Vault Lord."), so its pinned text-promises-absent-effect mismatch left
// and it joins the other Quest minions as unresolved ("Quest: ... Reward: ..." still has no grammar).
// 282 -> 283 (owner 2026-12-04, R-GRIFF-ENGRAVED-01): Griff's new text ("**Engraved.** When a friendly Beast dies in
// combat, summon this from hand. (Once per combat)") has no grammar yet; pinned by packages/sim/src/griffEngraved.test.ts.
// 283 -> 284 (owner 2026-12-06, R-ECHOKW-01): Wolvie now reads "give a friendly non-Wolvie Beast Rise"; the
// "non-<card>" target filter has no grammar yet; pinned by packages/sim/src/wolvieNoChain.test.ts.
// 284 -> 285 (owner 2026-12-06, R-RECALLER-SECONDDRAFT-01): Second Draft now reads "... to your hand (except for
// Recaller)"; the card-exclusion clause has no grammar yet; pinned by packages/sim/src/ownerFixes0807b.test.ts.
// 285 -> 287 (owner 2026-12-15): new Cascades content whose text the grammar does not parse yet. Each new card alone
// stayed inside the cap; White Belt Walter, Gilligan, Again! and Questie together reach 287.
// 287 -> 325 (Season 1, set 6, dev only, 2026-12-21): 41 new Season 1 objects the grammar does not parse. 20 are forks of
// cards already in this queue (the same sentences, new numbers); 21 are new wording (Phil, Pupu, Two-Tusk, Xavier, Angie,
// Isaac, Livapool, Charlie, Eugie, Danny, Soulminer, Theo, Fatecarver, Subject 1, Revenant, Black Ice, Chelseagrin, Gallows,
// Gulaag, Husk, Waster), each driven in its tribe's packages/sim/src/season1*.test.ts. 325 of 1452 is 22.4%.
// 325 -> 326 (2026-12-21): Season 1's Menagerie, "a random minion of each type in this game" (packages/sim/src/season1Runes.test.ts).
// 326 -> 339 (2026-12-21): Season 1's second planner pass, 13 more runes and cards in wording the grammar does not parse
// (Symphony and the changed and new runes), each driven in packages/sim/src/season1RuneRules.test.ts.
// 339 -> 343 (2026-12-22): Season 1's third planner pass, new wording among the rune reward minions, Engrave and the new runes
// (each driven in packages/sim/src/season1PlannerBake.test.ts).
// 343 -> 344 (owner 2026-12-22, R-S6-MORT-01): Mort, "Summons 1 more for every 2 Morts that died this game"
// (packages/sim/src/season1Undead.test.ts).
// 344 -> 345 (owner planner 2026-12-23, R-VAULT-LORD-01): Vault Lord, "give the enemy's Attack to adjacent minions"
// (packages/sim/src/evolvedForms.test.ts).
// 345 -> 347 (owner 2026-12-24, R-EQUIP-CHARGES-01): EMS and its Season 1 fork gained Gilded text, "Can be used twice per
// turn", the sentence the Gilded Lapidary and Pupu already print (packages/sim/src/equipment.test.ts).
// 347 -> 349 on 2026-12-25: Pip (its Quest is rolled per copy, so the def's text names no effect) and Tobin's Tagalong.
// 349 -> 365 on 2026-12-27: The Shard Weaver, the Core and her Shards that give something to the Core or one side of it, and Fable's
// legends (nexusCore.test.ts, story.test.ts).
// 365 -> 366 (owner 2026-12-29, R-S6-ORCHESTRAL-01): the Orchestral minions, "Improve your Orchestral minions"
// (packages/sim/src/orchestral.test.ts).
// 366 -> 367 (owner 2026-12-31, R-CORE-SPELLS-01): the Shard Weaver's own Shop spells, whose Shards the grammar does not know
// (packages/sim/src/coreSpells.test.ts).
// 367 -> 368 (owner 2027-01-02, R-CORE-BOUNDLESS-01): the Boundless Shard, which gives the Core a quoted ability like Ember and Battle do
// (packages/sim/src/nexusCore.test.ts).
const UNRESOLVED_CAP = 368;
/** Collapse floor: the parser fully consuming fewer objects than this means a grammar regression. */
const PARSED_FLOOR = 900;
/** The HARD ceiling (2026-09-11): the unresolved share of active objects may never reach this fraction again. A
 *  content PR cannot raise `UNRESOLVED_CAP` past it — past this line the grammar must grow, not the pin. */
const UNRESOLVED_SHARE_CEILING = 0.35;

describe('WP E classification — the §18-E exit gate', () => {
  it('every active object is classified into exactly one bucket; the totals reconcile', () => {
    expect(SWEEP.rows.length).toBe(CONTRACTS.length);
    const sum = Object.values(SWEEP.buckets).reduce((a, b) => a + b, 0);
    expect(sum).toBe(CONTRACTS.length);
  });

  it('NO unresolved parse is reported as a clean pass (§4.3/§11.1)', () => {
    for (const r of SWEEP.rows) {
      if (r.unresolvedCount > 0) {
        expect(r.bucket, `${r.contentId} has ${r.unresolvedCount} unresolved span(s) yet reads '${r.bucket}'`).not.toBe('parsed-equivalent');
      }
      if (r.bucket === 'parsed-equivalent') expect(r.unresolvedCount).toBe(0);
    }
  });

  it('the unresolved queue is ratcheted grow-loudly (cap + collapse floor)', () => {
    expect(SWEEP.buckets['unresolved-parse'],
      `unresolved-parse grew past the pin (${UNRESOLVED_CAP}) — either grow the grammar or move the pin CONSCIOUSLY, naming the new content`).toBeLessThanOrEqual(UNRESOLVED_CAP);
    expect(SWEEP.buckets['parsed-equivalent'],
      'parsed-equivalent collapsed below the floor — a grammar regression, not a content change').toBeGreaterThanOrEqual(PARSED_FLOOR);
  });

  it('HARD ceiling: the unresolved share stays below 35% of active objects — and the pin itself sits under it', () => {
    const share = SWEEP.buckets['unresolved-parse'] / CONTRACTS.length;
    expect(share, `${SWEEP.buckets['unresolved-parse']} of ${CONTRACTS.length} unresolved — the grammar must grow, the pin cannot`).toBeLessThan(UNRESOLVED_SHARE_CEILING);
    expect(UNRESOLVED_CAP / CONTRACTS.length, 'UNRESOLVED_CAP was raised past the hard ceiling — a content PR may not do that; extend the parser').toBeLessThan(UNRESOLVED_SHARE_CEILING);
  });

  it('verify-before-alarm: every mismatch is registry-pinned; no pin is stale', () => {
    expect(SWEEP.unpinnedMismatchIds,
      'NEW text mismatches — investigate each (real defect? parser mis-read? draft-contract gap?) and pin the verdict in KNOWN_TEXT_MISMATCH before it may stand').toEqual([]);
    expect(SWEEP.staleKnownIds,
      'stale KNOWN_TEXT_MISMATCH pins — the mismatch no longer reproduces; delete the entry').toEqual([]);
  });

  it('pinned taxonomies still match what the sweep observes (a pin cannot drift from its finding)', () => {
    for (const [id, pin] of Object.entries(KNOWN_TEXT_MISMATCH)) {
      const observed = SWEEP.mismatches.filter((m) => m.contentId === id).map((m) => m.taxonomy);
      expect(observed, `${id}: pinned taxonomy '${pin.taxonomy}' not among observed [${observed.join(', ')}]`).toContain(pin.taxonomy);
    }
  });

  it('the exceptions registry holds only owner rulings (none yet — §23: never auto-approved)', () => {
    expect(Object.keys(TEXT_EXCEPTIONS)).toEqual([]);
  });

  it('the approved-exception bucket mechanism works when an exception exists (injected)', () => {
    const subject = SWEEP.rows.find((r) => r.bucket === 'unresolved-parse')!;
    const injected = runTextSweep({
      contracts: CONTRACTS.filter((c) => c.contentId === subject.contentId),
      exceptions: { [subject.contentId]: { why: 'test-injected exception' } },
    });
    expect(injected.rows[0]!.bucket).toBe('approved-exception');
  });

  it('quests are textless by design and land parsed-equivalent, counted separately', () => {
    const quests = SWEEP.rows.filter((r) => r.contentType === 'quest');
    expect(quests.length).toBeGreaterThan(0);
    for (const q of quests) {
      expect(q.textless).toBe(true);
      expect(q.bucket).toBe('parsed-equivalent');
    }
    expect(SWEEP.textless).toBeGreaterThanOrEqual(quests.length);
  });
});

describe('parser — grammar spot checks over real printed text', () => {
  it('a simple spell parses fully (spiritfire: "Give a minion +2/+3.")', () => {
    const p = parseObjectText('Give a minion **+2/+3**.');
    expect(p.fullyParsed).toBe(true);
    expect(p.effects[0]?.kind).toBe('stat-buff');
    expect(p.effects[0]?.amount).toEqual({ attack: 2, health: 3 });
  });

  it('a bare keyword line parses fully with the letters (trainingdummy)', () => {
    const p = parseObjectText('**Taunt.** **Ward.**');
    expect(p.fullyParsed).toBe(true);
    expect(p.keywordLine).toEqual(['T', 'DS']);
  });

  it('a summon clause resolves count, token id and printed body (pack)', () => {
    const p = parseObjectText('**Deathrattle:** summon two 1/1 Pups.');
    expect(p.fullyParsed).toBe(true);
    expect(p.triggers[0]).toMatchObject({ event: 'onDeath', display: 'Deathrattle' });
    expect(p.effects[0]).toMatchObject({ kind: 'summon', summonCount: 2, refId: 'pup', amount: { attack: 1, health: 1 } });
  });

  it('an Avenge prefix carries its threshold (spellappraiser shape)', () => {
    const p = parseObjectText('**Avenge (3):** your Shop spells have **+1 Attack** this run.');
    expect(p.triggers[0]).toMatchObject({ event: 'avenge', threshold: 3 });
    expect(p.persistence.some((x) => x.kind === 'run-wide')).toBe(true);
  });

  it('a multiplier print parses with its extra-fire count (rune_fury)', () => {
    const p = parseObjectText('Your **Avenge** effects trigger twice.');
    expect(p.fullyParsed).toBe(true);
    expect(p.effects[0]).toMatchObject({ kind: 'multiplier-print', amount: { value: 1, unit: 'extra-fires' } });
  });

  it('an unparseable clause lands verbatim in unresolvedPhrases — never dropped', () => {
    const p = parseObjectText('Rotate the shop widdershins under a full moon.');
    expect(p.fullyParsed).toBe(false);
    expect(p.unresolvedPhrases[0]?.text).toContain('widdershins');
  });
});

/**
 * THE 2026-09-11 COVERAGE PASS — one positive fixture per grammar family (a real printed text parses to the
 * semantic the comparators read), one negative per family (a near-miss stays unresolved — an unresolved parse is
 * NEVER a clean pass), and one sabotage per comparator the families map onto (a deliberately wrong contract is
 * reported as verified-mismatch while the real contract is clean).
 */
describe('grammar families (2026-09-11) — positive fixtures', () => {
  it('a trigger prefix after a keyword sentence is read (the leading-space gap that hid ~45 objects)', () => {
    const p = parseObjectText('**Taunt.** **Echo:** give your **Beast Aura** **+2/+4**.');
    expect(p.fullyParsed).toBe(true);
    expect(p.keywordLine).toEqual(['T']);
    expect(p.triggers.map((t) => t.event)).toEqual(['onDeath']);
    expect(p.effects.at(-1)).toMatchObject({ kind: 'stat-buff', amount: { attack: 2, health: 4 }, target: { scope: 'your-beast-aura' } });
  });

  it('a conditional clause maps onto the content `on` vocabulary and the target carries its printed count', () => {
    const p = parseObjectText('When you spend 5 Gold, give 2 random friendly Dwarves **+5/+5**.');
    expect(p.fullyParsed).toBe(true);
    expect(p.triggers[0]).toMatchObject({ event: 'goldSpent' });
    expect(p.effects[0]).toMatchObject({ kind: 'stat-buff', amount: { attack: 5, health: 5 }, target: { cardinality: 'exactly', count: 2, random: true, friendly: true } });
  });

  it('a first-per-window subject sentence records subject, target and the first-n limit', () => {
    const p = parseObjectText('The first Shop spell you cast each turn gives your Rubies **+1/+1**.');
    expect(p.fullyParsed).toBe(true);
    expect(p.effects[0]).toMatchObject({ kind: 'stat-buff', amount: { attack: 1, health: 1 }, target: { scope: 'your-rubies' } });
    expect(p.effects[0]?.subject?.scope).toMatch(/^first-/);
    expect(p.limits.some((l) => l.kind === 'first-n')).toBe(true);
  });

  it('an improvement clause carries its step and its countdown', () => {
    const p = parseObjectText('**Ward.** Whenever you summon a Beast, give it **+3/+3**. Improves **+3/+3** every 3 Beasts summoned.');
    expect(p.fullyParsed).toBe(true);
    expect(p.triggers[0]).toMatchObject({ event: 'onSummon' });
    expect(p.effects.find((e) => e.kind === 'improvement')).toMatchObject({ amount: { attack: 3, health: 3 }, cadence: { every: 3 } });
  });

  it('a Ruby cast prints its count and target; an Equip prefix carries its charge count', () => {
    const ruby = parseObjectText('**Rally:** cast 2 Rubies on your minions.');
    expect(ruby.fullyParsed).toBe(true);
    expect(ruby.effects[0]).toMatchObject({ kind: 'cast-ruby', amount: { value: 2, unit: 'rubies' }, target: { scope: 'your-minions', cardinality: 'all' } });
    const equip = parseObjectText('**Equip Comet (4):** your next spell casts 2 additional times.');
    expect(equip.fullyParsed).toBe(true);
    expect(equip.triggers[0]).toMatchObject({ event: 'equip', threshold: 4 });
    expect(equip.effects[0]).toMatchObject({ kind: 'multiplier-print', amount: { value: 2 } });
  });

  it('a Start-of-Turn repeat, a named get, a token body and a limit sentence all resolve', () => {
    const rune = parseObjectText('Get a Gold Pouch. Repeat every Start of Turn.');
    expect(rune.fullyParsed).toBe(true);
    expect(rune.effects[0]).toMatchObject({ kind: 'get-card', refId: 'emberpouch', summonCount: 1 });
    expect(rune.effects[1]).toMatchObject({ kind: 'repeat', cadence: { of: 'Start of Turn' } });
    const token = parseObjectText('A 3/1 Dwarf that attacks immediately when summoned.');
    expect(token.fullyParsed).toBe(true);
    expect(token.effects[0]).toMatchObject({ kind: 'token-body', amount: { attack: 3, health: 1 }, action: 'attacks-immediately' });
    const limit = parseObjectText('Summon an exact copy of a friendly minion. Needs a free board slot. Once per game.');
    expect(limit.fullyParsed).toBe(true);
    expect(limit.effects.map((e) => e.kind)).toEqual(['copy', 'note', 'note']);
    expect(limit.effects[0]?.copyMode).toBe('exact');
  });

  it('Choose One with an elided verb, a stat transfer, a stat multiply and a consume all resolve', () => {
    const choose = parseObjectText('**Choose One:** give a minion **+4 Attack**, or **+4 Health**.');
    expect(choose.fullyParsed).toBe(true);
    expect(choose.effects.map((e) => e.amount)).toEqual([{ attack: 4, health: 0 }, { attack: 0, health: 4 }]);
    const transfer = parseObjectText("**Rally:** give this minion's Attack to 2 other friendly minions.");
    expect(transfer.fullyParsed).toBe(true);
    expect(transfer.effects[0]).toMatchObject({ kind: 'stat-transfer', target: { count: 2 } });
    const mult = parseObjectText('When you sell a Demon, this gains double its stats.');
    expect(mult.fullyParsed).toBe(true);
    expect(mult.effects[0]?.kind).toBe('stat-transfer');
    const consume = parseObjectText('**Shout:** target a friendly Demon. It Consumes a minion in the Shop.');
    expect(consume.fullyParsed).toBe(true);
    expect(consume.effects[1]).toMatchObject({ kind: 'consume', summonCount: 1, subject: { scope: 'it' } });
  });

  it('a scaler, a cost sentence, a subject-first attack and an ability grant all resolve', () => {
    const scaler = parseObjectText('Give a minion **+1/+1**, plus **+2/+2** for every 6 Gold spent this turn.');
    expect(scaler.fullyParsed).toBe(true);
    expect(scaler.effects[0]?.scaler).toMatchObject({ every: 6, amount: { attack: 2, health: 2 } });
    const cost = parseObjectText('Shop Spells cost 1 less this turn.');
    expect(cost.fullyParsed).toBe(true);
    expect(cost.effects[0]).toMatchObject({ kind: 'cost-mod', amount: { value: 1, unit: 'less' } });
    const attack = parseObjectText('**Start of Combat:** your left-most and right-most Beasts attack immediately.');
    expect(attack.fullyParsed).toBe(true);
    expect(attack.effects[0]).toMatchObject({ kind: 'attack-immediately', subject: { scope: 'your-left-most-and-right-most-beasts' } });
    const grant = parseObjectText('Your Gemheart Golems gain Echo: summon an exact copy of this without Echo.');
    expect(grant.fullyParsed).toBe(true);
    expect(grant.effects.map((e) => e.kind)).toEqual(['grant-ability', 'copy']);
    expect(grant.effects[1]?.copyMode).toBe('exact');
  });

  it('a hand summon and a comma-list get resolve with their targets / names intact', () => {
    const hand = parseObjectText('**Echo:** summon the highest-Health minion from your hand.');
    expect(hand.fullyParsed).toBe(true);
    expect(hand.effects[0]).toMatchObject({ kind: 'summon', summonCount: 1, target: { scope: 'the-highest-health-minion-from-your-hand' } });
    const list = parseObjectText('Get a random Beast, Demon, Dragon, Mech, and Undead.');
    expect(list.fullyParsed).toBe(true);
    expect(list.effects[0]?.refName).toBe('Beast, Demon, Dragon, Mech, and Undead');
  });

  it('every span the grammar reads is visible — as a claim or as a listed modifier (§4.3)', () => {
    const p = parseObjectText('**Echo:** give the right-most Shop minion **+3/+2** permanently.');
    expect(p.fullyParsed).toBe(true);
    expect(p.consumedModifiers.map((m) => m.text.trim())).toEqual(['permanently']);
    expect(p.persistence.some((x) => x.kind === 'permanent')).toBe(true);
  });
});

describe('grammar families (2026-09-11) — negative fixtures: a near-miss is never a clean pass', () => {
  const unresolved = (text: string, contains: string): void => {
    const p = parseObjectText(text);
    expect(p.fullyParsed, `${JSON.stringify(text)} must NOT fully parse`).toBe(false);
    expect(p.unresolvedPhrases.map((u) => u.text).join(' | ')).toContain(contains);
  };

  it('an unmapped conditional stays an unresolved trigger even though its body parses', () => {
    const p = parseObjectText('When the moon is full, give your minions **+1/+1**.');
    expect(p.fullyParsed).toBe(false);
    expect(p.triggers[0]?.event).toBe('conditional:unknown');
    expect(p.effects[0]?.kind).toBe('stat-buff'); // the partial parse is honest — the claim it DID read stays
  });

  it('an unmapped cadence subject, a non-Gold "gain", a stray verb and a bespoke summon all stay unresolved', () => {
    unresolved('Every 5 moonbeams, get a Gold Pouch.', 'Every 5 moonbeams');
    unresolved('Gain 30 seconds on your turn timer next turn.', 'gain 30 seconds'.replace('gain', 'Gain'));
    unresolved('Improve your Rubies by **+1/+1** and dance.', 'dance');
    unresolved('Summon a token with stats equal to its Ruby bonuses.', 'token');
  });

  it('a name stops at a relative clause; a bespoke first-per-window body stays unresolved', () => {
    unresolved('Get 5 Rubies that give **+3/+3**.', 'that give');
    unresolved('The first minion you buy each turn refills its Shop slot.', 'refills');
  });

  it('a whole-sentence note is recognized only from the tight list — free prose is not a note', () => {
    unresolved('Needs a free board slot and a cup of tea.', 'cup of tea');
  });
});

describe('grammar families (2026-09-11) — sabotage: each new comparator convicts a doctored contract', () => {
  type Contract = (typeof CONTRACTS)[number];
  const one = (id: string): Contract => {
    const c = CONTRACTS.find((x) => x.contentId === id);
    if (!c) throw new Error(`${id} left the registry`);
    return c;
  };
  const withPlain = (c: Contract, edit: (plain: Record<string, unknown>) => void): Contract => {
    const e = structuredClone(c.effects![0]!);
    if (e.amount?.kind !== 'const') throw new Error('fixture expects a const amount');
    edit(e.amount.plain as Record<string, unknown>);
    return { ...c, effects: [e] };
  };
  const taxonomiesOf = (c: Contract): string[] => runTextSweep({ contracts: [c] }).mismatches.map((m) => m.taxonomy);

  it('composite wrong-amount (Beardsley: +3/+3 beside every/improve)', () => {
    expect(taxonomiesOf(one('b2_beardsley'))).toEqual([]);
    expect(taxonomiesOf(withPlain(one('b2_beardsley'), (p) => { p.attack = 4; }))).toContain('wrong-amount');
  });

  it('wrong-target-count (Billings: "give 3 random friendly Dwarves")', () => {
    expect(taxonomiesOf(one('dw_billings'))).toEqual([]);
    expect(taxonomiesOf(withPlain(one('dw_billings'), (p) => { p.count = 2; }))).toContain('wrong-target-count');
  });

  it('improvement step and countdown (Beardsley, pre-2026-10-07 text: "Improves +3/+3 every 3 Beasts summoned")', () => {
    // Beardsley now prints "...and improve this" (owner 2026-10-07), which states no step or cadence, so no live card
    // carries this shape. The comparator stays provably alive on the historical text + params, parsed explicitly.
    const OLD = '**Ward.** Whenever you summon a **Beast**, give it **+3/+3**. Improves **+3/+3** every **3 Beasts** summoned.';
    const OLD_G = '**Ward.** Whenever you summon a **Beast**, give it **+6/+6**. Improves **+6/+6** every **3 Beasts** summoned.';
    const historical = withPlain(one('b2_beardsley'), (p) => { p.attack = 3; p.health = 3; p.improve = 3; p.every = 3; });
    const sweep = (c: Contract): string[] => runTextSweep({ contracts: [c], parseOf: () => parseObjectText(OLD), goldenParseOf: () => parseObjectText(OLD_G) })
      .mismatches.map((m) => m.taxonomy);
    expect(sweep(withPlain(historical, (p) => { p.improve = 5; }))).toContain('wrong-amount');
    expect(sweep(withPlain(historical, (p) => { p.every = 4; }))).toContain('wrong-threshold');
  });

  it('Ruby-cast count (Ruby Roach: "cast a Ruby on your minions")', () => {
    expect(taxonomiesOf(one('k3_rubyroach'))).toEqual([]);
    expect(taxonomiesOf(withPlain(one('k3_rubyroach'), (p) => { p.count = 2; }))).toContain('wrong-amount');
  });

  it('cadence prefix (Scale: "Every 5 Gold you spend")', () => {
    expect(taxonomiesOf(one('rune_scale'))).toEqual([]);
    expect(taxonomiesOf(withPlain(one('rune_scale'), (p) => { p.per = 7; }))).toContain('wrong-threshold');
  });

  it('conditional-clause and Equip triggers compare against the contract trigger vocabulary', () => {
    const billings = one('dw_billings');
    expect(taxonomiesOf({ ...billings, triggers: [{ event: 'onBuy', phase: 'shop' }] })).toContain('wrong-trigger');
    const artificer = one('ce3_artificer');
    expect(taxonomiesOf(artificer)).toEqual([]);
    expect(taxonomiesOf({ ...artificer, triggers: [{ event: 'onPlay', phase: 'shop' }] })).toContain('wrong-trigger');
  });

  // (The Gem Gorger / Cavern Fiend `rubyCast` text case was retired 2026-10-10 with the card: archived, it holds no
  // active contract, and no active card says "you cast N spells" over `rubyCast` any more.)

  it('Brood Matron (reworked 2026-11-20): Avenge (2) reads clean, and a doctored threshold convicts', () => {
    const brood = one('brood');
    expect(brood.gildedDelta?.kind).toBe('multiply');
    expect(taxonomiesOf(brood)).toEqual([]);
    expect(taxonomiesOf({ ...brood, triggers: [{ event: 'avenge', phase: 'combat', threshold: 3 }] })).toContain('wrong-threshold');
  });
});

/**
 * THE AURA VOCABULARY (owner ruling 2026-08-28 — decision q-word-lg-scope-01, REVISE).
 *
 * The run-wide reach that used to print as "wherever they are" / "everywhere" now prints as an AURA noun:
 * "give your Beast Aura +8/+8". Wording only — no mechanic, id or effect path moved. This lane is the
 * grow-loudly guard: a new card cannot reintroduce a retired scope tail, and the parser must keep reading
 * the Aura target (LG-SCOPE-01 carries the rule).
 */
describe('the Aura vocabulary — LG-SCOPE-01', () => {
  const corpus = wordingCorpus();

  it('NO live printed text uses a retired scope tail ("wherever they are" / "everywhere")', () => {
    const offenders = corpus.filter((r) => RETIRED_SCOPE_TAIL_RE.test(r.text)).map((r) => `${r.id}: "${r.text}"`);
    expect(offenders,
      'the retired scope vocabulary is back in printed text — name the Aura instead ("your Imp Aura +4/+4"), per LG-SCOPE-01').toEqual([]);
  });

  it('the Aura noun is live, and every printed Aura rides the "your <Tribe> Aura" shape', () => {
    const auraRows = corpus.filter((r) => /\bAura\b/.test(r.text));
    expect(auraRows.length, 'no printed text names an Aura — the rebrand has been reverted').toBeGreaterThan(0);
    for (const r of auraRows) {
      expect(AURA_TARGET_RE.test(r.text), `${r.id} prints "Aura" outside the "your <Tribe> Aura" shape: "${r.text}"`).toBe(true);
    }
  });

  it('the guide entry is the owner-approved canon with a machine-checkable predicate', () => {
    const entry = LANGUAGE_GUIDE.find((e) => e.id === 'LG-SCOPE-01')!;
    expect(entry.status).toBe('approved');
    expect(entry.contested).toBeUndefined(); // settled — the advisor may now flag, the deck no longer asks
    expect(new RegExp(entry.predicate!.deprecated).test('give your Beasts +8/+8 wherever they are')).toBe(true);
    expect(new RegExp(entry.predicate!.deprecated).test('give your Beast Aura +8/+8')).toBe(false);
  });

  it('the settled wording pair no longer produces a Sitting-3 question (it self-retired)', () => {
    expect(buildWordingQuestions().map((q) => q.id)).not.toContain('q-word-lg-scope-01');
  });

  it('the parser reads an Aura target: trigger, scope and amount all resolve', () => {
    const p = parseObjectText('**Echo:** give your **Beast Aura** **+8/+8**.');
    expect(p.fullyParsed).toBe(true);
    expect(p.triggers[0]).toMatchObject({ event: 'onDeath', display: 'Echo' });
    expect(p.effects[0]).toMatchObject({ kind: 'stat-buff', verb: 'give', amount: { attack: 8, health: 8 } });
    expect(p.effects[0]?.target).toMatchObject({ cardinality: 'all', scope: 'your-beast-aura', friendly: true });
  });

  it('the parser reads the Attack-only and "improve … by" Aura shapes', () => {
    const atk = parseObjectText('**Battlecry:** Give your **Undead Aura** **+1 Attack**.');
    expect(atk.fullyParsed).toBe(true);
    expect(atk.effects[0]).toMatchObject({ kind: 'stat-buff', amount: { attack: 1, health: 0 } });
    expect(atk.effects[0]?.target).toMatchObject({ scope: 'your-undead-aura' });

    const imp = parseObjectText('**Avenge (3):** improve your **Imp Aura** by **+6/+6**.');
    expect(imp.fullyParsed).toBe(true);
    expect(imp.effects[0]).toMatchObject({ kind: 'stat-buff', verb: 'improve', amount: { attack: 6, health: 6 } });
    expect(imp.effects[0]?.target).toMatchObject({ scope: 'your-imp-aura' });
  });

  it('the rewritten cards kept their exact magnitudes (wording only — zero mechanical change)', () => {
    // The 2026-08-28 rebrand carriers, with the numbers they printed before it.
    const magnitudes: Record<string, number[]> = {
      kennel: [1, 3, 1] /* owner rework 2026-11-14 (R-KENNEL-01): +1 Attack, Avenge (3) since 2026-11-25, improve by +1 Attack (a rework, not the rebrand) */, grim: [6, 5] /* owner balance 2026-12-15: +6/+5 (was +8/+8). Before that: owner ruling 2026-09-28 (R-AURA-03): flat "+8/+8 this combat", replacing the 2026-09-24 per-Echo tally */, trophystalker: [5, 5, 5, 5],
      deathswarmer: [1], forsakenweaver: [4], lanternofsouls: [5], // Lantern +3 → +5 on 2026-09-14 (owner buff, not the rebrand)
      scrapherald: [2, 2], chorusengine: [4, 4, 2], b2_armadiyo: [2, 4],
      rune_summoning: [3, 3] /* owner balance 2026-10-07: +2/+2 → +3/+3 (a buff, not the rebrand) */, rune_cinder_ledger: [3, 6, 6],
    };
    for (const [id, nums] of Object.entries(magnitudes)) {
      const row = corpus.find((r) => r.id === id);
      expect(row, `${id} vanished from the printed corpus`).toBeTruthy();
      expect((row!.text.match(/\d+/g) ?? []).map(Number), `${id}'s printed numbers moved — this was a wording change only`).toEqual(nums);
    }
  });
});

describe('sabotage — every comparator is provably alive (§4.5)', () => {
  it('a doctored parse amount is detected as wrong-amount (and the real parse is clean)', () => {
    const spiritfire = CONTRACTS.filter((c) => c.contentId === 'spiritfire');
    expect(spiritfire.length).toBe(1);
    const clean = runTextSweep({ contracts: spiritfire });
    expect(clean.mismatches.filter((m) => m.taxonomy === 'wrong-amount')).toEqual([]);
    const doctored = runTextSweep({
      contracts: spiritfire,
      parseOf: (t) => {
        const p = parseObjectText(t.text);
        for (const e of p.effects) if (e.kind === 'stat-buff' && e.amount) e.amount = { attack: 3, health: 3 };
        return p;
      },
    });
    expect(doctored.mismatches.some((m) => m.contentId === 'spiritfire' && m.taxonomy === 'wrong-amount')).toBe(true);
  });

  it('a doctored guide rule produces a doctored recommendation (the advisor reads the registry)', () => {
    const objects = [textObjectOf(CONTRACTS.find((c) => c.contentId === 'rune_fury')!)];
    const real = runRewriteAdvisor({ objects, guide: LANGUAGE_GUIDE });
    expect(real.filter((f) => f.ruleIds.includes('LG-DOCTORED-99'))).toEqual([]);
    const doctoredRule: LanguageGuideEntry = {
      id: 'LG-DOCTORED-99', topic: 'general', rule: 'DOCTORED: "twice" is banned', evidence: [], status: 'seeded',
      predicate: { deprecated: '\\btwice\\b', canonical: 'an additional time' },
    };
    const doctored = runRewriteAdvisor({ objects, guide: [doctoredRule] });
    expect(doctored.some((f) => f.ruleIds.includes('LG-DOCTORED-99') && f.suggestedText?.includes('an additional time'))).toBe(true);
  });

  it('a doctored gilded factor is detected as wrong-gilded-amount (and factor 2 is clean)', () => {
    const base = { contentId: 'pack', contentType: 'minion' as const, revision: 1, reviewStatus: 'extracted' as const };
    const clean = runTextSweep({
      contracts: [{ ...base, gildedDelta: { kind: 'multiply', factor: 2, description: 'real ×2' } }],
    });
    expect(clean.mismatches.filter((m) => m.taxonomy === 'wrong-gilded-amount')).toEqual([]);
    const doctored = runTextSweep({
      contracts: [{ ...base, gildedDelta: { kind: 'multiply', factor: 3, description: 'DOCTORED ×3' } }],
    });
    expect(doctored.mismatches.some((m) => m.contentId === 'pack' && m.taxonomy === 'wrong-gilded-amount')).toBe(true);
  });
});

describe('authority honesty — §6.1 drives the finding class', () => {
  it('the xerox text is FIXED (2026-09-10: "an exact copy") — and a doctored plain wording against the approved contract is a verified-text-defect', () => {
    expect(SWEEP.findings.find((x) => x.contentIds.includes('hero:xerox')), 'no live finding: the printed text names the copy mode').toBeUndefined();
    const xerox = CONTRACTS.find((c) => c.contentId === 'hero:xerox')!;
    // A hero power's text object reads the LIVE power text, so the doctoring goes through `parseOf`.
    const doctored = runTextSweep({
      contracts: [xerox],
      parseOf: (t) => parseObjectText(t.contentId === 'hero:xerox' ? 'Summon a copy of a friendly minion. Needs a free board slot. Once per game.' : t.text),
    });
    const f = doctored.findings.find((x) => x.contentIds.includes('hero:xerox'));
    expect(f?.class, 'an approved contract + an unmarked "copy" is a conviction, not a question').toBe('verified-text-defect');
    expect(f?.severity).toBe('error');
  });

  it('draft-contract mismatches are questionable, never convictions', () => {
    for (const f of SWEEP.findings.filter((x) => !x.contentIds.includes('hero:xerox'))) {
      expect(f.class, `${f.id}: a draft-contract text mismatch may only be questionable`).toBe('questionable-interaction');
      expect(f.status).toBe('needs-ruling');
    }
  });

  it('the implemented taxonomy is the only vocabulary findings use', () => {
    const implemented = new Set<string>(IMPLEMENTED_TAXONOMY);
    for (const m of SWEEP.mismatches) expect(implemented.has(m.taxonomy), `unimplemented taxonomy '${m.taxonomy}' emitted`).toBe(true);
  });
});

describe('the rewrite advisor — recommendations only (§11.4/§23)', () => {
  const objects = CONTRACTS.map(textObjectOf);
  const recs = runRewriteAdvisor({ objects, guide: LANGUAGE_GUIDE });

  it('every recommendation is class wording-recommendation, severity info, with the current text quoted', () => {
    // No live recommendation is expected as of 2026-09-10 (Selfless Sentinel's "Divine Shield" was the last one;
    // LG-TWICE-01 is contested and never advises). The detector is proven on a doctored object below.
    const doctored = runRewriteAdvisor({
      objects: [{ ...textObjectOf(CONTRACTS.find((c) => c.contentId === 'selfless')!), text: '**Deathrattle:** give a friend a **Divine Shield**.' }],
      guide: LANGUAGE_GUIDE,
    });
    expect(doctored.some((f) => f.ruleIds.includes('LG-KEYWORD-01') && f.suggestedText?.includes('Ward')), 'the Ward rule still advises on a doctored "Divine Shield"').toBe(true);
    for (const f of [...recs, ...doctored]) {
      expect(f.class).toBe('wording-recommendation');
      expect(f.severity).toBe('info');
      expect(f.observed, `${f.id} does not quote the current text`).toBeTruthy();
    }
  });

  it('predicate suggestions preserve mechanics (pure term swaps — numbers untouched)', () => {
    for (const f of recs.filter((x) => x.suggestedText)) {
      const nums = (s: string): string[] => s.match(/\d+/g) ?? [];
      expect(nums(f.suggestedText!)).toEqual(nums(String(f.observed)));
    }
  });

  it('contested and reserved guide rules never advise (the Sitting-3 deck asks; the owner rename is theirs)', () => {
    const advisedRules = new Set(recs.flatMap((f) => f.ruleIds));
    for (const e of LANGUAGE_GUIDE.filter((x) => x.contested || x.reserved)) {
      expect(advisedRules.has(e.id), `${e.id} is contested/reserved yet the advisor cited it`).toBe(false);
    }
  });
});

describe('the Sitting-3 deck builder', () => {
  it('is deterministic and derives one question per still-inconsistent guide rule', () => {
    const a = buildWordingQuestions();
    const b = buildWordingQuestions();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.length).toBeGreaterThan(0);
    for (const q of a) expect(q.id).toMatch(/^q-word-lg-[a-z]+-\d{2}$/);
  });

  it('never asks about a reserved pair (the owner\'s in-flight Rebirth rename)', () => {
    const ids = buildWordingQuestions().map((q) => q.id);
    expect(ids).not.toContain('q-word-lg-keyword-02');
  });

  it('every fresh statement rides the owner\'s fly-through bar (≤ 30 words before the micro-tail)', () => {
    for (const q of buildWordingQuestions()) {
      const words = (q.statement.split('—')[0] ?? '').trim().split(/\s+/).filter(Boolean).length;
      expect(words, `${q.id} is ${words} words`).toBeLessThanOrEqual(30);
      expect(q.statement).toContain('✓ yes');
    }
  });
});
