# 2026-12-10 — Runeforge board fit is tribe only

Owner: "I wanna remove the mechanic matching piece. It should just have the tribe based matching. Match at least 1
tribe that a player is 'in' which is 2 or more at basic and 3 or more at epic."

`boardSynergyTags` returns only the tribes at the forge threshold and `runeFitTags` returns only a rune's tribes (gate
plus tribe words in its text). `drawRuneOffer` lost the mechanic fallback: one pool, one predicate.

Second tribe (owner, same day): a player in 2+ tribes rolls 30% (`SECOND_TRIBE_CHANCE`) per in-tribe the offer misses;
a hit replaces a non-matching slot with a rune of that tribe.

Consequences worth knowing:
- A board with no tribe at the threshold gets no guaranteed slot (it used to get a mechanic match).
- A rune of no tribe never fits, so it always rolls the 40% pivot discount. Before, a neutral rune whose text named a
  mechanic on the board was exempt. Expect more discounted neutral runes.
- Offers for a given seed change. Not checked: how a replay recorded before this change reads its Runeforge offers.

`runeSynergies` (content) still derives the mechanic tags; the strategy packages read them.
