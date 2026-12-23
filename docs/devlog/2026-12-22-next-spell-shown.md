# 2026-12-22: Which spell will it cast? (R-TEXT-NEXT-SPELL-01)

Suulomade on Discord, passed on by the owner: show the spell that spell-casting runes and Equipment will cast.

- `nextSpell.ts` answers "which spell" for minions and Equipment from the same run fields their effects read. `NextSpellLine.tsx` draws the
  "Now: ..." line with the spell's picture. Rune tips get it through `runeTipLines`, so the rack, the hero slot, the lobby rail and spectators match.
- Newly shown: Recollection (Equipment), Recurrence, and Sequencing's payout. Minions add the spell to their hover popup.
- Fixed on the way: Spellvault Drake's text named Second Draft, which it never copies.
- Not included: effects that cast a RANDOM spell (nothing is decided yet) and ones that cast the left-most spell in your hand (it is on screen).
