# 2026-12-20: Brakka's attack gets a heavy axe hit (R-BRAKKA-CUT-01)

Owner: "there isn't any sort of impact sound. It's more of just the slice sound, which I want to keep, but I would also like there to
be like a heavy swipe thud type sound, like he's striking with an axe across." They picked one of five versions from a listening page:
"Let's do B body slam, but there's a metal clang at the way end of the sound effect that I want to make sure is not part of this."

- **Added** (`cleanCut/cutSound.ts`): `taunt-whoosh`, then `wrestle-bigslam` and `combo-punch` together, each placed so its own loudest
  moment is heard at 490, as Brakka reaches the minions. The slice and everything else in the strike is untouched.
- **Taken out:** `equipclang` at 1069, as the halves met. It was in the original mix too, not only in the new versions: measured layer by
  layer, it was the only thing audible after 1.07 s. Nothing replaces it, so the attack now ends quiet.
- The loudest moment goes up about 1 dB, to about -20, the top of the range the game's other special effects sit in (-20 to -27).

Chosen and checked as plain mixes of the clips; the levels are measured, not heard, by the builder.
