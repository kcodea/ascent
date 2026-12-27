# Damage in the Shop has a hit to show

Owner, 2026-12-26: "we need hit numbers and animations. Make sure to write this into the oracle too for similar effects". A Fel Spikes that
died in the Shop took the Health off your minions with no spikes and no numbers; Gasket's Rally had the same gap.

- **Engine.** Shop damage that stays goes through `openShopVolley` and `landShopStrike` (`recruit.ts`), which record who threw each hit, who
  took it and in which volley. A guard test fails on any other bare `health -=`.
- **Shop.** `shopStrike/strikePlan.ts` says when each part shows and `strikeFx.ts` draws it with the card's own combat binding. It reuses the
  destroy beat's window, so everything that already waited for a death now waits for the hit as well.
- **End of Turn.** A `shopStrike` consequence is the volley; `struck` on `statsChanged` and `cardDestroyed` is the hit. `compileTimeline` uses the same planner.
- **Trap.** The plan is made in a render. Reading a flight time with `getDef` there, before the effect primitives load, caches every def
  empty for the session. `strikeTravel.ts` holds the number, and a test keeps it equal to the def.
- **Rule.** `R-FX-SHOP-STRIKE-01`.
- **Gilded Fel Spikes.** Owner, same day: "Shop should match combat". It sprays twice for 4 in the Shop, no longer once for 8, so Demon damage
  watchers (Rad Rachel) answer both hits. `R-FELSPIKES-GILD-SHOP-01`.
