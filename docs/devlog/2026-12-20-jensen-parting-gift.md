# Jensen & Fi's Parting Gift (R-JENSEN-GIFT-01)

Mike picked "A, Parting Gift" from the concept page for Jensen & Fi ("For Jensen and fee, the A parting gift option is fantastic, and
let's keep that one."). Their Deathrattle destroys the minion that killed them; now their bundle of dynamite tumbles out of their
empty place, bounces once, lands on the killer, the fuse burns down, and it blows. Sound: "Fuse and big bang", the first on the page
(Mike named none; "Low and heavy" and "Comedy" are the other two in the same concept file).

## How it fits the fight

- **The blast is a moment of its own.** The engine logs the destroy as a `dmg` stamped `factory:deathrattleDestroyKiller:onDeath`,
  then the killer's `death`. Before, both sat inside the clash's damage moment, so the killer left with Jensen. `compileMoments` and
  `buildBeats` now cut before that hit (`choreo/partingGift.ts` `giftEnd`), so the killer stands, numbers and all, until it goes off.
- **The clock waits for the fuse.** The play starts as Jensen dies (or as a Sylus repeat pays out), its time 0 is the purple Echo
  skull's burst, and the beat that takes the killer off the board waits for `blowIn()`. That beat calls `blow()`: the blast, the bang
  and the killer's `data-blown` (its card hidden, `styles.css`) are one frame. A replay opened on that beat plays only the blast.
- **Whatever the clash already killed falls before the bang** (`doomedDeaths.ts`, the same hoist summons use), not after it.
- **Jensen's place stays open** (`holdslot` + `ghostHolds`) until the blast, as Grim's does for his mask.
- **The stock pieces of a death are switched off for the killer on that beat**: the damage number (it would read 1000+), the burst,
  the clatter and its big-kill wait, the `death-dissolve` def and the stock shake. Its own Deathrattle skull, Rise or Rebirth play
  after, in the engine's order.
- **Brakka.** `sameBlow` no longer joins a gift onto the blow before it, so a Jensen cut down by Brakka gets its own blast.

## Look

- The picture is a pure function of time (`giftDraw.ts`), drawn on the shared fire surface with four shapes of its own (`giftFuel.ts`).
  The dynamite is Mike's own picture of it (owner 2026-12-20: "i created a new dynamite image to use instead of the one you cut
  out"), cropped to the bundle and shrunk to 400 x 277 (`dynamite.webp`, 31 KB), with a soft shadow painted once from it. The spark
  he painted at the fuse, its rays and its glow are taken out of the shipped copy (the sticks, bands and rope are his, untouched;
  two faint rays over a stick end were painted over from the paint around them), because the effect draws a live, burning spark
  there. His bundle is chunkier and its lit end is the rope's tip at the lower left, so it is drawn 178 x 124 (the bundle itself
  as long on the table as the sketch's, 187), turns and lands on the bundle's middle, lies at -30 degrees, and comes to rest a
  little up and right of the card's middle so the spark stays clear of the Attack badge (`giftDraw.ts` `LAND`, `fuseAt`).
- The sketch's dark smoke and scorch and its `dim` are left out (R-FX-NO-DARKEN-01): the dust is pale.
- The outer fire and the card's pieces lie under the other cards, so no number is covered; only the fireball's heart, the fuse and
  the dynamite are above them.

## Sound level

Every gain is the approved mix times 0.38. Rendered offline over its loudest 400 ms, that is exactly as loud as Grim's Bone and Bell
(-21.7 dB on the bench, which the game's own measure puts at -24.3), so about -24 dB in the game. The fuse before it is about 6 dB
quieter. Nobody has listened to it in the game yet.

## What the engine does that shaped this

- The killer is destroyed once. A Sylus repeat after that finds no killer (even one that Rebirthed) and throws nothing.
- A mutual kill logs no gift at all.
- A Warded killer loses the Ward to the killing blow, so the gift always lands.

## Not covered

- Shop and End of Turn: Jensen's Deathrattle has no killer there, so nothing changes.
- Two Jensens killed by the same swing each throw; filmed only as a test case, not side by side.
