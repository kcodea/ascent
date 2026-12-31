import type { Keyword } from '@game/core';

/**
 * THE glossary — the ONE definition of every keyword / trigger / mechanic term the game's shipped text uses
 * (cards, spells, runes, Equipment, hero powers, Gifts). Three surfaces read it and none carries its own copy:
 *
 *   • the hover pill column (`KeywordDefs`, via `detectCardKeywords`) — every entry with a text hit or badge,
 *     rendered in THIS order (never text-appearance order, so the column never reflows between cards);
 *   • the Compendium glossary (`MinionBook.tsx`) — the same entries sectioned by `section`, each row wearing the
 *     medallion glyph of its `mechanic` (the `MECHANICS` registry) or its own `icon`, and clickable as a card
 *     filter when a card in scope carries it;
 *   • term colouring (`termColour.ts`) — every `name` + `aliases` is painted in rules text.
 *
 * `name` is the DISPLAYED term (post-`terms.ts` renaming — Ward, Echo, Flurry, Execute, Rise, Shout, Attachment,
 * Gilded); classic names live in `aliases` so detection still matches raw text. `badge` is the schema keyword
 * code when the term is also a badge keyword — those entries appear whenever the card carries the badge, even
 * if the word isn't in its text. `detectRe` raises the pill on a lower-case phrase the text uses instead of a
 * capitalised term ("summon … from your hand", "permanently") — those phrases are detected but never coloured.
 *
 * A term is added here in the SAME PR that adds it to shipped text — `keywordGlossaryCoverage.test.ts` walks
 * every shipped text both ways (every coloured term has a definition; every definition is used somewhere, or is
 * listed there as deliberately kept). Definitions are owner-reviewed (spec 2026-08-20; Equip / Starform /
 * Collapse / Amplified verbatim 2026-09-18); the true-up of 2026-09-18 re-read the engine for each. Tribe names
 * are deliberately excluded (they are coloured, not defined).
 */
export type GlossarySection = 'triggers' | 'combat' | 'build' | 'tokens';

/** The Compendium's section order + titles. */
export const GLOSSARY_SECTIONS: readonly { id: GlossarySection; title: string }[] = [
  { id: 'triggers', title: 'Triggers' },
  { id: 'combat', title: 'Combat keywords' },
  { id: 'build', title: 'Build & shop' },
  { id: 'tokens', title: 'Spells & tokens' },
];

export interface KeywordDef {
  /** Stable key + React key. */
  id: string;
  /** Displayed header word, e.g. 'Ward'. */
  name: string;
  /** Extra strings to match in card text (classic names, plurals, etc.). Coloured like the name. */
  aliases: string[];
  /** The schema badge code, when this term is also a badge keyword. */
  badge?: Keyword;
  /** One-line player-facing definition. */
  def: string;
  /** Compendium section. */
  section: GlossarySection;
  /** Extra detection on a lower-case phrase (never coloured). */
  detectRe?: RegExp;
  /** When set, REPLACES the name / alias word-boundary matcher for pill detection AND term colouring: the name is
   *  the displayed header but is never matched on its own. For a term whose bare word is also ordinary text
   *  (Sell: "Sell a friendly minion", "Sells for 2 Gold") so only its keyword form raises the pill. */
  match?: RegExp;
  /** The `MECHANICS` registry id this term IS — the Compendium row takes that mechanic's glyph + card predicate. */
  mechanic?: string;
  /** Compendium glyph for a term with no registry mechanic (`Icon.tsx` name). */
  icon?: string;
  /** false = Compendium only, never a hover pill (Watcher has no text term). Default true. */
  pill?: boolean;
  /** false = the word keeps the body text colour on cards. Default true. */
  coloured?: boolean;
  /** true = the Compendium row is never a card filter (Gilded is a display state, not a card property). */
  inert?: boolean;
}

export const KEYWORD_GLOSSARY: KeywordDef[] = [
  // ── Triggers ───────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'shout', name: 'Shout', aliases: ['Battlecry'], section: 'triggers', mechanic: 'shout', def: 'Triggers when you play this minion from your hand.' },
  { id: 'echo', name: 'Echo', aliases: ['Deathrattle', 'Deathrattles', 'Echoes'], section: 'triggers', mechanic: 'echo', def: 'Triggers when this minion dies.' },
  { id: 'startofcombat', name: 'Start of Combat', aliases: [], badge: 'SC', section: 'triggers', mechanic: 'startCombat', def: 'Triggers immediately when combat begins, before any attacks.' },
  { id: 'startofturn', name: 'Start of Turn', aliases: [], section: 'triggers', icon: 'refresh', def: 'Triggers at the start of each of your turns, as the Shop phase opens.' },
  { id: 'endofturn', name: 'End of Turn', aliases: [], section: 'triggers', mechanic: 'endTurn', def: 'Triggers at the end of each Shop phase, before you fight.' },
  { id: 'avenge', name: 'Avenge', aliases: [], section: 'triggers', mechanic: 'avenge', def: 'Avenge (N): triggers each time N of your minions have died this combat.' },
  // Pummel (owner keyword 2026-09-21): the damage-dealt threshold trigger — "**Pummel (40):** …" on Han Gover,
  // "**Pummel (6):** …" on Goldvein. Declared like Avenge (N): the name matches the printed "Pummel (X)" on its
  // word boundary, the number stays in the card text, and the `pummel` mechanic supplies the medallion glyph.
  { id: 'pummel', name: 'Pummel', aliases: ['Pummels'], section: 'triggers', mechanic: 'pummel', def: 'Pummel (X): Triggers each time this minion has dealt another X damage. The damage count carries over between combats.' },
  { id: 'rally', name: 'Rally', aliases: [], badge: 'RL', section: 'triggers', mechanic: 'rally', def: 'Triggers each time this minion begins to attack in combat.' },
  { id: 'slaughter', name: 'Slaughter', aliases: [], badge: 'SL', section: 'triggers', mechanic: 'slaughter', def: 'Triggers whenever this minion kills an enemy.' },
  // Overflow (owner keyword 2026-09-19): the `summonOverflow` trigger's printed form — "**Overflow:** …" on every
  // card / rune that reacts to a summon finding no room. Wording is the owner's verbatim.
  { id: 'overflow', name: 'Overflow', aliases: [], section: 'triggers', mechanic: 'overflow', def: 'When a minion is summoned, but does not have space on your board.' },
  // Sell (owner keyword 2026-09-23): the `onSell` trigger's printed form, "**Sell:** …" on every minion that does
  // something when IT is sold (Hoard Whelp, Salvatore McKlusky, River Drake, Beggy, Cheap Date, Traveling Salesman,
  // the three Revelers). Since #2203 every printed sell verb is the capitalised keyword (R-TEXT-SELL-CAPS-01), and the
  // owner broadened the pill to match (2026-10-21): it raises on every Sell mention, "When you **Sell** a minion",
  // "**Sells** for 2 Gold", "**Selling**", as well as the "Sell:" lead, so the definition covers both meanings in one
  // line. Case-sensitive like every term: a lower-case "sell" / "sold" never raises it.
  { id: 'sell', name: 'Sell', aliases: ['Sells', 'Selling'], section: 'triggers', mechanic: 'sell', def: 'Return a minion to the Shop for Gold. "Sell:" effects trigger when this minion is sold.' },
  { id: 'bleed', name: 'Bleed', aliases: [], section: 'triggers', mechanic: 'bleed', def: "Marks random enemies at Start of Combat. Every few attacks in the fight, each marked enemy still alive takes this minion's Attack." },
  { id: 'chooseone', name: 'Choose One', aliases: [], section: 'triggers', mechanic: 'chooseOne', def: 'When you play it, pick one of its two effects.' },
  // Compendium-only for now: the row names the scroll medallion. The printed text already spells out goal and reward.
  { id: 'quest', name: 'Quest', aliases: [], section: 'triggers', mechanic: 'quest', pill: false, coloured: false, def: 'Finish the goal to earn the Reward. The Quest starts over at the start of your next turn.' },
  // Compendium-only: no shipped text says "Watcher" — the medallion + codex row name the reactive family.
  // Wording is the owner's verbatim (2026-09-21).
  { id: 'watcher', name: 'Watcher', aliases: [], section: 'triggers', mechanic: 'watcher', pill: false, def: 'A card that triggers off other minions.' },

  // ── Combat keywords ────────────────────────────────────────────────────────────────────────────────────────
  { id: 'taunt', name: 'Taunt', aliases: [], badge: 'T', section: 'combat', mechanic: 'taunt', def: 'Enemies must attack this minion before any other until it is destroyed.' },
  { id: 'ward', name: 'Ward', aliases: ['Divine Shield'], badge: 'DS', section: 'combat', mechanic: 'ward', def: 'Blocks the first instance of damage it would take, then breaks.' },
  // Owner's wording verbatim (2026-09-26). A Resilient Ward also carries Ward (DS), so both pills show.
  { id: 'resilientward', name: 'Resilient Ward', aliases: [], badge: 'RW', section: 'combat', icon: 'shield', def: 'Takes 2 hits to break.' },
  { id: 'execute', name: 'Execute', aliases: ['Venomous'], badge: 'V', section: 'combat', mechanic: 'execute', def: 'Any damage it deals to a minion destroys that minion. Lost after use.' },
  { id: 'flurry', name: 'Flurry', aliases: ['Windfury'], badge: 'W', section: 'combat', mechanic: 'flurry', def: 'When attacking in combat, attacks twice.' },
  { id: 'crit', name: 'Critical Strike', aliases: ['Crit', 'Critical'], badge: 'CR', section: 'combat', mechanic: 'crit', def: 'Its attack has a chance to deal double damage.' },
  // Rise returns the PRINTED body at 1 Health; Rebirth returns the full current body (GAME-RULES, 2026-09-16).
  { id: 'rise', name: 'Rise', aliases: ['Reborn'], badge: 'R', section: 'combat', mechanic: 'rise', def: 'Returns once when destroyed with 1 health.' },
  { id: 'rebirth', name: 'Rebirth', aliases: [], badge: 'RB', section: 'combat', mechanic: 'rebirth', def: 'Returns once when destroyed with all of its stats, buffs and keywords.' },
  { id: 'cleave', name: 'Cleave', aliases: [], badge: 'C', section: 'combat', mechanic: 'cleave', def: 'Its attack also strikes the minions on both sides of its target.' },
  // RICOCHET (owner 2026-11-30, R-RICOCHET-01; Pit Lord). Compendium glyph: the generic target icon (no medallion art yet).
  { id: 'ricochet', name: 'Ricochet', aliases: [], badge: 'RC', section: 'combat', icon: 'target', def: 'When this attacks, half its damage is also dealt to 2 random other enemy minions.' },
  // CHARGE + DECOY (owner design 2026-12-19, R-CHARGE-01 / R-DECOY-01). Not on any live card yet. The definitions are the
  // owner's lines (2026-12-19), trimmed to the house style. No medallion art yet: generic glyphs, like Ricochet.
  { id: 'charge', name: 'Charge', aliases: [], badge: 'CH', section: 'combat', icon: 'up', def: 'Takes 50% damage while attacking.' },
  { id: 'decoy', name: 'Decoy', aliases: [], badge: 'DY', section: 'combat', icon: 'target', def: 'When summoned, the next attacker hits this first. If it kills it, it then attacks its first target too.' },
  { id: 'immune', name: 'Immune', aliases: [], badge: 'IMM', section: 'combat', mechanic: 'immune', def: 'Takes no damage.' },
  { id: 'stealth', name: 'Stealth', aliases: [], badge: 'ST', section: 'combat', mechanic: 'stealth', def: "Can't be attacked until it attacks, then loses Stealth." },
  // Owner wording verbatim (2026-10-24, R-ENGRAVE-04). "Effects" here are the keywords it gains (R-ENGRAVE-03).
  { id: 'engraved', name: 'Engraved', aliases: [], badge: 'EG', section: 'combat', mechanic: 'engraved', def: 'Keeps all stats and effects gained during combat.' },
  // "permanently" marks a combat-time gain that outlives the fight (LG-DURATION); shop gains are permanent by default.
  // Wording is the owner's verbatim (2026-09-21).
  { id: 'permanent', name: 'Permanent', aliases: [], section: 'combat', icon: 'heart', detectRe: /\bpermanent(?:ly)?\b/, def: 'Imbues/Buffs carry through the run permanently.' },

  // ── Build & shop ───────────────────────────────────────────────────────────────────────────────────────────
  // Attachment welds by DROPPING the card onto a friendly minion that shares one of its types (`magnetizesTo`).
  { id: 'attachment', name: 'Attachment', aliases: ['Magnetic', 'Magnetize', 'Attach'], badge: 'M', section: 'build', mechanic: 'attachment', def: 'Play it directly onto a friendly minion that shares its type to fuse in its stats and keywords.' },
  { id: 'consume', name: 'Consume', aliases: ['Consumes'], badge: 'CN', section: 'build', mechanic: 'consume', def: 'Devours a minion from shop to gain their stats.' },
  { id: 'fodder', name: 'Fodder', aliases: [], badge: 'FD', section: 'build', mechanic: 'fodder', def: 'A minion that is automatically consumed by a random friendly demon when it appears in shop.' },
  { id: 'discover', name: 'Discover', aliases: [], section: 'build', mechanic: 'discover', def: 'Choose one of three offered cards to keep.' },
  // EVOLVE (owner 2026-12-03, R-EVOLVE-TEXT-01): every evolve Quest prints "**Reward:** **Evolve** into **<Name>**."
  // and nothing more. The evolved form's own text lives on the hover reference card. Wording is the owner's verbatim.
  { id: 'evolve', name: 'Evolve', aliases: ['Evolves'], section: 'build', mechanic: 'evolve', def: 'The minion permanently changes into the referenced evolution.' },
  // Card text never prints the capitalised term, so the name match never fires: `detectRe` is the only hit. Spend
  // triggers read "Every **5 Gold** spent, …" (owner ruling 2026-11-17, one wording for every repeating spend
  // trigger: Coinfire Forewoman, Tapkeeper, and the other gold-sink cards); the bare verb ("Whenever you spend
  // Gold") still counts. The comma keeps "for every 6 Gold spent this turn" scalers (Patch Job) out, as before.
  { id: 'spend', name: 'Spend', aliases: [], section: 'build', mechanic: 'spend', detectRe: /\bspend\b|\bGold\**\s+spent,/i, def: 'Triggers an effect based on how much Gold you spend. The Gold you spend adds up across turns.' },
  // Aura — the run-wide scope noun (owner ruling 2026-08-28): "your <Tribe> Aura". Wording is the owner's
  // verbatim (2026-09-21).
  { id: 'aura', name: 'Aura', aliases: ['Auras'], section: 'build', icon: 'up', def: 'A run wide bonus for every minion that it suits. Carries through the Shop phase and combat.' },
  // The Spirits' hand-summon (owner design 2026-09-09): an exact copy at the moment of summon, the card stays.
  { id: 'summonfromhand', name: 'Summon from hand', aliases: [], section: 'build', icon: 'house', detectRe: /\bsummon(?:ed|s)?\b[^.]*?\bfrom your hand\b/, def: 'Summons an exact copy of a minion in your hand into combat. The card stays in your hand and can be summoned this way once per combat.' },
  // Equipment minions print "**Equip <Name> (cost):**" — the word "Equip" is the text hit that raises the pill
  // (no schema badge: `on: 'equip'` is an effect trigger, not a keyword). Runes that say "Equip minion" raise it too.
  { id: 'equip', name: 'Equip', aliases: [], section: 'build', mechanic: 'equip', def: 'Can be triggered once per turn, per equipment, for a cost. Each extra copy you play adds a charge.' },
  { id: 'equipment', name: 'Equipment', aliases: [], section: 'build', icon: 'anvil', def: 'An ability granted by an Equip minion, held in a slot beside your hero power. Rebuilt every Start of Turn from the minions you still have.' },
  // Wording is the owner's verbatim (2026-09-18).
  { id: 'amplified', name: 'Amplified', aliases: ['Amplify', 'Amplifies'], section: 'build', icon: 'gear', def: 'An Amplified Equipment will trigger its effect twice for no additional gold.' },
  { id: 'gilded', name: 'Gilded', aliases: ['Golden', 'Gild', 'Gilding'], section: 'build', icon: 'crown', inert: true, def: 'A single minion formed from 3 copies of itself that gains increased effects and combines all stats.' },
  // ORCHESTRAL (Season 1, R-S6-ORCHESTRAL-01): a group of neutral minions, not a tribe.
  { id: 'orchestral', name: 'Orchestral', aliases: [], section: 'build', icon: 'sound', def: 'A group of musicians. Improving them raises what each one gives for the rest of the game.' },

  // ── Spells & tokens ────────────────────────────────────────────────────────────────────────────────────────
  { id: 'shopspell', name: 'Shop spell', aliases: ['Shop spells', 'Shop Spell', 'Shop Spells'], section: 'tokens', icon: 'mana', def: 'A spell offered from the shop. Cannot be sold.' },
  { id: 'ruby', name: 'Ruby', aliases: ['Rubies'], match: /(?<![A-Za-z])(?<!Special )(?:Ruby|Rubies)(?![A-Za-z])/, section: 'tokens', icon: 'ember', def: 'A Kobold spell that can be applied to minions to permanently increase their stats. Not a shop spell.' },
  { id: 'specialruby', name: 'Special Ruby', aliases: ['Special Rubies'], section: 'tokens', icon: 'ember', def: 'A Ruby that is not the plain one: Warding, Golden, Splintered, Ripple or Dark, each as likely. It does something extra on a Kobold.' },
  // BOUNCE (owner 2026-12-02, R-RUBY-01): Reflektion, Splintered Ruby, Candle Conduit and the Conduit runes
  // print "bounces". A bounce is never a cast. Lower-case in card text, so `detectRe` raises it.
  { id: 'bounce', name: 'Bounce', aliases: ['Bounces'], section: 'tokens', icon: 'refresh', detectRe: /\bbounce(?:s|d)?\b/i, def: 'The stats land again on another friendly minion. A bounce does not count as a cast of the spell or effect.' },
  { id: 'ale', name: 'Dwarven Ale', aliases: ['Ale', 'Ales'], section: 'tokens', icon: 'flame', def: 'A set of Dwarf spells that provide various benefits. Count as shop spells.' },
  // Gifts (owner design 2026-08-26): a spell class of its own — see `cards/gifts.ts`.
  { id: 'gift', name: 'Gift', aliases: ['Gifts'], section: 'tokens', icon: 'gift', def: 'A free spell put into your hand by a rune, hero or card. It casts like any spell but is never a Shop spell: never in the Shop and never copied, and only a rune that says so can Discover one.' },
  // Set 3 since 2026-10-14 (authored for Set 4, owner 2026-10-13): a spell a minion GRANTS, temporary in hand and in what it gives. See `sim/whisper.ts`.
  { id: 'whisper', name: 'Whisper', aliases: ['Whispers'], section: 'tokens', icon: 'gift', def: 'A temporary spell that disappears if not used. Stats and effects granted to your warband are not permanent.' },
  { id: 'clue', name: 'Clue', aliases: ['Clues'], section: 'tokens', icon: 'gift', def: 'A free hand spell: give a friendly minion +1/+1, then every later Clue gives +1/+1 more.' },
  // The Celestials' token (Set 4 since 2026-10-14) + its cash-out verb (owner ask 2026-09-12: "Collapse" gets its own pill and the Starform
  // itself is a noun the cards reference, so it is explained on the side too). Neither is a schema badge — the
  // pills render from the text hit alone, like Shout — so `badge` is deliberately absent (the badge test pins the
  // 17 schema codes exactly). The Starform pill shows on every Celestial that names it; the owner wants that.
  // Wording is the owner's verbatim (2026-09-18).
  { id: 'starform', name: 'Starform', aliases: ['Starforms'], section: 'tokens', icon: 'star', def: 'A minion that occupies a Shop slot and stays in place until purchased or destroyed. Purchasing a Starform grants stats to the left-most Celestial.' },
  { id: 'collapse', name: 'Collapse', aliases: ['Collapses'], section: 'tokens', icon: 'skull', def: "Grant 50% of your Starform's stats to 3 Celestials and destroy it." },
  // DUOS-ONLY CARDS (owner design 2026-10-30, R-DUOS-CARDS-01): the Duos verb (Handout, CueBee). The lower-case phrases
  // ("passes a card", "first pass each turn") raise it too, so every pass card explains it.
  // GILDED AND PASSING (owner 2026-10-31, R-DUOS-PASS-GOLDEN-MANUAL-01, `duosPassBlocked`): a Gilded minion CAN be passed
  // from hand; only a spell that passes cannot take one (`targetNoGolden`). The text says exactly that.
  { id: 'pass', name: 'Pass', aliases: [], section: 'build', icon: 'gift', detectRe: /\bpass(?:es)? (?:a card|a Shop Spell|each turn)\b/, def: "Give a card from your hand to your teammate. It goes to their hand. Spells that pass can't target a Gilded minion." },
];

/** Glossary entries that can raise a hover pill (everything but the Compendium-only rows). */
export const PILL_GLOSSARY: KeywordDef[] = KEYWORD_GLOSSARY.filter((d) => d.pill !== false);

/** Entries by id. */
export const GLOSSARY_BY_ID: Readonly<Record<string, KeywordDef>> = Object.fromEntries(KEYWORD_GLOSSARY.map((d) => [d.id, d]));
