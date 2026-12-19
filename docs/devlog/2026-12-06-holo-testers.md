# Holographic testers: named accounts always find a holo (R-PROG-PACK-38)

**Why.** The holographic drop is a 1% roll on the one live server, and `holoPermille` is one number for every player.
Testing the full loop (find one, see it in the Collection, switch it) by raising that number would hand every player
holographic versions. There is no separate dev backend: a dev server is the same game against the same Supabase.

**What.** `supabase/migrations/2026-12-26-holo-testers.sql` adds `pack_holo_testers` (service role only) and replaces
`open_pack`: for an account on the list the five holographic draws handed to the roll are 0 instead of random. The roll
(`progression_pack_roll_holo`) is untouched, so `packRoll.ts` and the parity tests need nothing.

**Use.** Run the file after `2026-12-23-holo-skins.sql`, then add an account by email (the insert is in the file's
header). Delete the row to end it. Delete the account's `player_cosmetic_holos` rows to find the same versions again.
A tester still needs `holoPermille` above 0, and still only gets a holo on a duplicate minion skin.

**Re-run order.** Any older file that defines `open_pack` puts back one that ignores the list: run this file after it.
