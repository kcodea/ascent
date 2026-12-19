# 2026-11-30 — Swapping in an Equip minion equips its Equipment

Owner report (Shop screenshot, Darah): *"swapping in an equip minion should equip the equipment"*. Darah's
**Swap** ("Swap a friendly minion with a random minion in the Shop.", `kind: 'displace'`) brought in Alchemist
Frank and the Equipment slot stayed empty.

**Root cause.** The Equip (`on: 'equip'` → `grantEquipment`) ran only inside `playCard`, the played-from-hand
chokepoint. `swapWithTavern` (shared by Darah's Swap and the Displacement spell) deliberately places the incoming
minion without a play, so it skipped the Equip along with the Shout. The Start-of-Turn rebuild then picked Frank up
from the board, so the Equipment only appeared a turn late.

**Fix.** The Equip loop moved out of `playCard` into `fireEquip(ctx, card)` (recruit.ts), unchanged, and
`swapWithTavern` calls it on the incoming body. Same grant, same Gilded precedence, same `equipIsNews` gate on the
`equip` cue, so the UI plays the existing equip animation anchored on the swapped-in card. The Shout still does
not fire. Swapping an Equip minion back OUT behaves like a sale (the Equipment stays for the turn; the rebuild
drops it with no source left). Rule R-EQUIP-SWAP-01; tests `packages/sim/src/swapEquips.test.ts` (6, all fail
without the fix).

**Other ways a minion reaches the board in the Shop without a play** (NOT changed; the owner ruled on Swap only).
Every one of them already gets its Equipment at the next Start-of-Turn rebuild; only the same-turn grant is missing.

| Path | Today | Recommendation |
| --- | --- | --- |
| Rope Wrangler Echo, hand → board (`recruit.ts`) | no same-turn grant | equip (same shape as Swap) |
| `grantMinionToHandOrBoard` with a full hand (rewards, Darah × Genesis copy) | no same-turn grant | equip |
| Triple: the Gilded body lands on the board when the hand is full (`reducer.ts`) | a held plain Equipment is not upgraded until next turn | equip (the Gilded upgrade) |
| `summonCopyFromHandShop` (a copy of a hand card summoned to board) | no same-turn grant | equip |
| Shop Echo summons / Rayse sprouts | no Equip minion is summoned today | equip if one ever is |
| Funeral on Loan (`landBorrowed`) | lands then dies at once; no grant | leave, or ask |
| Xerox copy, Ancient copies (`exactBoardCopy`) | a copy of a board minion whose Equipment is already held | leave (nothing to gain) |
| Shop Rise / Rebirth bodies | the dead body's Equipment is already held this turn | leave |
| Quest evolve / Ascend (`evolveBoardCard`) | no evolve target is an Equip minion today | equip if one ever is |
| Duos refused pass returning to board | was granted when first played | leave |
