# 2026-12-02 — Tradesman × Fortune banks a free Refresh, once per Shop (R-ANCTRADES-02)

Owner bug report: with a free Refresh banked, buying a minion did not add to the free-Refresh count, and the next
Refresh did not tick the count down (it spent Fortune's separate "next Refresh costs 0" flag instead). Owner ruling:
"it should just add a tick of a free refresh ... a max of 1 free refresh per shop with a minion purchase".

Now: the first minion bought from each Shop adds 1 to `RunState.freeRolls` (`ancientTradesBuy`); `tradesBuyBankedThisShop`
blocks more from the same Shop and `rollTavern` clears it on every new Shop (any Refresh or the turn-start roll). Power
text: "The first minion you buy from each Shop gives you a free Refresh. Free Refreshes: N. This Shop: ready/used."
The old pending flag (`tradesNextRefreshFree`) is no longer set; an old save carrying it spends it once.
