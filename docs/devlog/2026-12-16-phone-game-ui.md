# The game itself, laid out for a phone (2026-12-16)

Mike gave live feedback on a phone test build and each round shipped to the same link. What a later session needs to know:

- **The board is as large as the screen allows** (`PHONE_BOARD_SPAN`, `runInsets` in `stage.ts`): the rail is at the right edge, the
  board is against it, spare width goes left. The camera cut-out keeps its room only at its own end.
- **Hero Select is the desktop's showcase cards.** The old banners are gone on touch, and the game start and fight transitions play on phones.
- **One menu button** (`PhoneGameMenu.tsx`) replaces the corner squares in a game. Its last tile is Options, because the sheet it opens is titled Settings.
- **Whole-card offers have two lifts**: Choose One and the hero power Discover (`.disc-full`) are placed separately in `touchUi.css`.
- **A scale on an opponent's rune slot must keep the ring's own 1.65** (`--hd-slotN-s`), or the rings shrink instead of growing.
- **The player's rune slots never move.** An Equipment stands left of them (`data-pz-strip`), with its description above it while held or aimed.
- **The mode panel dims the side menu by itself**: the menu is in another stacking context, so the page's dimmer cannot cover it.
- Only phones change. Every rule is keyed to `data-touch-small`, `data-phone-zoom` or the side menu.

A card held until the ping menu opened could still be dropped (moved, sold) by letting go: the long press reset itself on the release before the drag read it. The drag now asks `longPressTookFinger()`, which stays true through that release.

Not reviewed on a phone yet: the fight summary and the end-of-game results. A full ten-card hand covers the hero on the smallest iPhone.

Rules: R-PHONE-ZOOM-03, R-PHONE-HERO-SHOWCASE-01, R-PHONE-GAME-MENU-01, R-PHONE-BUFFS-TAP-01, R-PHONE-CHOICES-01, R-PHONE-EQUIP-01, R-PHONE-EQUIP-SWAP-01, R-PHONE-PLAYLINE-01,
R-PHONE-BOARD-READ-01, R-PHONE-PLAY-01, R-PHONE-COLLECTION-BAR-01.
