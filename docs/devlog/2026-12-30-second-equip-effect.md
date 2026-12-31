# A second Equip minion plays the equip effect (2026-12-30)

Michael: "if you have an equipment equipped, playing a second of the same equip minion doesn't trigger the equipment
effect ... it should".

- It was silent on purpose. The owner ruled on 2026-08-28 that a duplicate plays nothing, because it added nothing.
- Since 2026-12-15 every copy adds a charge (R-EQUIP-COPIES-01), so that reason was gone. The charge was always granted;
  only the effect and the sound were missing.
- `fireEquip` now stamps the `equip` cue for every copy, plain or Gilded, played or swapped in. `equipIsNews` is deleted.
- Unchanged: the Start of Turn re-equip (once per Equipment), a rune that grants an Equipment already held (silent, it
  adds no charge), and the slot's light sweep (only when its picture changes, owner 2026-08-29).

Rule: R-FX-EQUIP-COPY-01.
