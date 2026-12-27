# Everything: Disperse takes a different minion

Owner, 2026-12-27: the rune that gives Everything "needs a 'different' modifier. It can currently target itself which is broken". Each use on itself doubled its stats.

- `DISPERSE` now sets `neverItsGranter`, the flag the Leash already used, and both texts say "a different friendly minion". Every Everything that granted it is refused, so two copies cannot feed each other (the reading "different" has on Wolvie, Griff and Chimerus).
- `fireEquipmentFree` (Counterrotation, Dismantling) passed no granters, so a free fire ignored that flag. It now honours it, which closes the same gap for the Leash.
- Rule R-EQUIP-DISPERSE-01.
