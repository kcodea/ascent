# Hot Hands counts Ruby casts, and Danny adds a cast instead of doubling

- Casey: "i have rubies cast twice from hand rune and casting on danny, which is an additional time, this should count as 3
  casts in this case for hot hands per ruby cast".
- `handRubyCastCascades` now gets `castsMade`, the number every other cast tally uses. Hot Hands adds all of it to its meter
  and fires once per 4 crossed. Each fire is one landing per Kobold (Gilded 2); it used to be one per time the 4th card cast.
- The reported case made 4 casts in the engine, not 3: Danny repeated each of Resonance's 2. His casts now add to the play once
  (`addsExtra` on `fireOnRubyPlayed`), the way Suulomades already does. A Ruby cast on him by a minion or rune is unchanged.
- Sleight of Hand and Loose Change still count Ruby cards (the 2026-11-30 ruling).
