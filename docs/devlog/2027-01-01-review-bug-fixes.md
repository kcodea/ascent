# Nine bugs from the codebase review

Mike picked nine bugs off the review page (2027-01-01). What a later session would otherwise re-derive:

- **Taken Shop minions** (R-SHOP-TAKE-BUFFS-01): buying, Swap, Buyout and Lasso each built the minion their own way. Every
  free take now uses `buildTakenBody`. A new way to take a Shop minion must use it too.
- **Free buys** (R-FREE-BUY-ONE-01): `offerBuyPrice` says whether the first-buy perk or an armed charge paid (`firstBuyFree`).
- **Underdweller + Wishbone** (R-SOULKEEPER-REPEAT-01) and **Quillen + Ancient of War** (R-ANCQUILL-03).
- **Versus rooms open** (R-VERSUS-OPEN-ROOMS-01): the badge lived only on the menus the party home replaced, and its test
  ran with the old menus on, so it stayed green. `versusOpenRoomsHome.test.tsx` mounts the real home and top bar.
- **Graphics reset** (R-FX-DETACH-KEEP-01): `pixiFx.detach()` now takes an effect's own containers off the stage before it
  destroys the app, instead of adding a clear hook to about 45 effect files. Reproduced in Chromium: the second Burnthrough
  after a detach threw `Cannot read properties of null (reading 'set')`; now it plays.
- **Hub mutes** (R-MOD-SANCTION-01): `hubWorker.ts` stamps the mute like the Versus Worker. Live after the next hub deploy.
- **Ship key check** (R-SHIP-KEY-CHECK-01) and **speed reports** (R-PERF-REPORT-EACH-GAME-01).
