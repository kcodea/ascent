# The Gold fountain in Versus rooms

Michael, asked if the Fountain should play in Versus rooms too: "Yes on versus rooms."

- Selling a minion during a Versus match already used it: a match runs the normal Shop.
- The room players see is the party home (`partyHome/versusRoomHome.tsx`), and it had only a sell sound. A seat left for the spectators now throws
  the coins there for everyone in the room (`partyHome/roomSale.ts`). The classic room screen (DEV comparison only) swaps its old `coin` burst too.
- `playGoldFountainAt` is the fountain with no counter: nothing to hide behind, so every coin draws in front. The effects canvas sits under
  the title screen, so `body.coins-over-menu` lifts it, only while coins are in the air.
- Phones hide the effects canvas on menus to save memory, so they get the sound alone.
