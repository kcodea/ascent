# Hero balance: Hunch, Merrin, Ayse, Brackus, Underdweller, Gorr, Membrance, Pete

**Owner list (Kevin, 2026-12-29).** The numbers are in R-HEROBAL-01 and the amended pairing rules. What a later session would otherwise re-derive:

- **Power numbers are named constants now** (`heroes.ts`: `SUMMIT_LOCK_GOLD`, `SPELLBOOK_START_COST`, `LUCKY_SEAT_NEED`, `CONTRABANANA_EVERY` / `_COUNT`). The text, the reducer and the button counter read the same one.
- **Merrin's charges** (`pocketCharge.ts`) follow Darah's Swap charge: one more use after the turn's own, kept until used. A charge still costs 1 Gold, charges stack, and Shop deaths count. Those three are readings, flagged to the owner.
- **Pete took over two of his own pairings.** Two right-most minions is the base power, so Genesis became the Indy pairing and Time the frozen Shop upgrade. `contrabandCount` and `contrabandEveryShop` are gone.
- **Contrabanana used to eat Golden Monkeys.** It runs after the Refresh's own watchers, so it replaced a Monkey an Indy had just added. With Genesis (4 Refreshes) and the new cadence (2) that was every single Monkey. It now skips tokens (R-PETE-01).
- **Pete × Time** is `elevateShop` with `minionsOnly` and `keepAtCap`: the player froze a top-tier minion on purpose, so it is kept, not re-rolled.
- **Ayse × Bonds went back to its first version** (+5/+6 to the two ends): "needs only 2" had become the base power. Owner picked it.
- A rule id is never reused, so the returned Ayse pairing is R-ANCAYSE-07 (its first life was R-ANCAYSE-06).
