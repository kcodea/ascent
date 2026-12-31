# Hot Hands counts Ruby casts, not Ruby cards

- Casey: "i have rubies cast twice from hand rune and casting on danny, which is an additional time, this should count as 3
  casts in this case for hot hands per ruby cast".
- `handRubyCastCascades` now gets `castsMade`, the number every other cast tally uses. Hot Hands adds all of it to its meter
  and fires once per 4 crossed. Each fire is one landing per Kobold (Gilded 2); it used to be one per time the 4th card cast.
- The engine makes 4 casts in the reported case, not 3: each of Resonance's 2 repeats on Danny. Asked, Casey picked 4, so
  Danny is unchanged and that Ruby counts 4.
- Sleight of Hand and Loose Change still count Ruby cards (the 2026-11-30 ruling).
