# 2026-12-19: two Shop clean-ups Mike asked for while playing

- **Offers do not fly their medallions.** A minion on offer swaps its Attack / Health medallion the moment its number
  crosses a milestone (R-MILESTONE-LOCKIN-01). `Card` takes an `offer` prop, set only by the Shop row in `Recruit.tsx`.
  The warband, the hand and combat keep Lock In.
- **The dark ring is gone.** It was the `shop-buff-shout` def (a card-shaped oval of dark purple shards and two dark smoke
  rings), bound to Contract Butcher, Market Tormentor, Enigma and Picnic. The def is deleted. Those cards fall back to the
  Shop's shared `shop-buff-purple` and the shared Shout pulse (R-FX-SHOP-BUFF-RING-01). It was easy to mistake for part of
  Consume, because Enigma's buff lands on the same beat as the meal.
