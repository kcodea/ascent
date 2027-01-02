# 2027-01-02: The old menus and five other retired systems are gone

Owner picks from the code review page: "Remove: The old menus", "The old Versus server", "The 17-round course leftovers",
"Unused card effects", "Replaced effect pictures", "Netlify and itch.io release scripts".

**The old menus.** The party home has been the production UI since 2026-11-05 (R-PH-PRODUCTION-01). Everything only the
DEV switch "Party home (prototype)" could reach is deleted: the title and mode cards, the full-screen Versus room, browser and
options window, the old Settings panel, the Compendium window, the old Career, Leaderboard, Recent Games, Live Games,
Collection and chest shop layouts, and their CSS and dev tuners. The switch itself is gone, so old and new can no longer be
compared side by side.

- Each page's host (`Career.tsx`, `RecentGames.tsx`, `CollectionScreen.tsx`, ...) still does the reading and the rules and hands
  one view to the party home's page, which draws it.
- The tests of the old layouts now drive the screens players see. Sixteen rules that described only the old room or mode
  screen are retired in `registry/retired.ts`; others say where the current screen differs.
- **Found while moving the tests, not changed:** the Leaderboard and Recent Games draw no portrait frame (R-PROG-FRAMES-LIST-01),
  and a game row in a list plays no menu sound (R-SFX-GAMEROWS-01). Both rules are marked PARTIAL.
- **Left in on purpose:** the `.rankedconfirm` window styles (the Aether and Pack Shop pop-ups wear them), `.modepick` (the
  Ancients prompt), and the Title Logo tuner, whose font and weight still reach the menus.

**The unused card effects.** 100 effect factories no card, rune, quest or hero used. Twenty more are kept because tests use them
as probes; a new test fails when an unused one appears.

**The Supabase Versus function.** The code is gone from the repo. If `versus-resolve` is still listed in the Supabase project, an
owner deletes it there.
