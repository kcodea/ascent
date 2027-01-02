# The trip into the Pack Shop waits for the shop

Michael, 2027-01-01: the trip into the Pack Shop (menu, Shop tab) sometimes played before the shop had loaded. He chose "Wait, and load early".

**Why it happened.** The trip ran on fixed timers (the dive at about 1.75 s), while the packs were first asked for on the press and the scene was
built, and its pictures fetched, only once the answer was in. A late answer dived back onto the menu.

**Now.** The dive has two conditions: the usual hold is over, and the shop says it is ready.

- `shopScene.ts` fires `onReady` once: every dressing picture, backdrop layer and visible pack is in (or failed), and a frame with them has been drawn.
- `PackShop.tsx` adds its own page's pictures, with an 8 s limit so one stalled picture cannot keep the player outside.
- `ServerPackShop` adds the offers: a kept answer opens at once while it is re-read, unless its window is over.
- `ShopDoorTrip` waits with the land drifting, offers Back after 5 s, takes Esc, and turns back onto the failed message. Try again plays the trip again.
- `warmPackShop.ts` asks for the packs and fetches the pictures on the menu's idle time, once per account and page load. Nothing is decoded or kept.

The woosh starts 0.58 s before the dive, so a shop that gets ready after 1.17 s delays the dive by its own lateness, never by a fixed step.
The real server's answer time was not measured.
