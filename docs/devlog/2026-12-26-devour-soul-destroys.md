# Devour Soul destroys its target (2026-12-26)

Owner: "Destroy a minion and give its stats to a friendly minion", so that it triggers death effects. Tier 5, 3 Gold and
the random recipient are unchanged.

- `spellDevour` gives the stats first, then destroys through `pendingDeath` (hand cast) or `destroyMinionInShop` (any other
  caster, or while another death waits).
- The dying body stays on the board for the destroy beat, so `castSpell` skips "cast on this" reactions and Lorekeeping for
  this spell. Without that, Reflector, Mirrorwing and Runefire would cast the destroy again on a friend.
- Accepted combo: a minion with Rebirth gives its full stats away and returns whole. If it proves too strong, raise the cost.
- Rule: R-DEVOUR-DESTROY-01. The archived hero Devourer's power is untouched.
