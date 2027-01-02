# The Shard Weaver's Core can't be copied (R-CORE-NOCOPY-01)

- Casey: "Shardweaver's core shouldn't be copyable from spells or hero powers. The minion should not be able to be duplicated".
- Before: a fight made real combat copies (Xerox, Mirror March, Wick, Genesis extras), and in the Shop the copy was made and then dropped by
  `keepCore`, so the spell or the once per game power was lost for nothing. Other heroes could get a bare Core from a Shard Weaver's board (Flash, Memory, Trophy).
- Now one question, `canCopy(cardId)` in `core/effects/arena.ts`, asked by every copy. Aimed: refused, not spent. Random, highest or first: the next minion.
  Fixed place (left-most, the one to the left): nothing. The hand and summon chokepoints refuse it too, so a new copy effect is safe by default.
- Returning is not copying: Rise, Rebirth, Reclaim and Crucible still bring the one Core back. Reclaim with the Ancient of Time brings back one, not two.
- It reads the card id, so every Awakening is covered, including ones added later.
