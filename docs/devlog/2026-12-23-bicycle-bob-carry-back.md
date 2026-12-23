# 2026-12-23: Bicycle Bob's combat gift, and who gave a permanent gain (R-BOB-COMBAT-ONLY-01, R-PERMA-LABEL-01)

Mike's report: Bicycle Bob does not say "permanently" but its combat stats stayed, and in the Shop they were listed as
"Flowing Monk".

- **Bob:** the 2026-09-18 build made the combat gift permanent. The owner's 2026-10-10 ruling (a triggered buff lasts the
  fight unless the card says "permanently") came later and was never applied to it. It is now a plain `arena.buff`.
- **The name:** about 17 effects wrote `permaGain` by hand. Only two said who gave it (`permaLabel`), so the settle fell
  back to "Flowing Monk". They all go through `ctx.buffForGood` now, which books one row per giver (`permaGifts`). A Rise
  freezes those rows with the rest of the carry-back. `permaLabel` is gone.
- The reducer keeps its "Flowing Monk" fallback only for results saved before this.
