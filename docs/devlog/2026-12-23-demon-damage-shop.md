# Demon damage counts in the Shop (2026-12-23)

The owner asked whether Ruins and Rad Rachel count Spinetail's damage. In a fight they did; in the Shop they did not.

- Spinetail's Shop hits go through the Shop arena's `woundAll`, which never called `fireShopDemonDealtDamage`. It does now, once per hit, when the dealer is a Demon minion.
- Ruins, Leech, Axeman and Impossible Todd had no Shop half at all. They have one now, so a Shop-fired Fel Spikes or Gasket feeds them too.
- Shop gains are permanent, so the numbers are large: on a full board of seven, one Spinetail Shout gives every minion +14/+7 with Rad Rachel, and +14/+14 with one copy of Ruins.

Rule: R-DEMON-DMG-SHOP-01.
