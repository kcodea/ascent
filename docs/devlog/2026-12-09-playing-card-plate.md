# 2026-12-09: the Playing Card plate, four suits dealt per card (R-PROG-PLATE-SUITS-01)

**Ask** (Kevin): "Create a card back that resembles a playing card and have it be a random card suit so there's rng to
what suit the back plate is." Ancient. After several rejected rounds (ornate, minimal fantasy, silhouette) the brief
settled as "a regular playing card style, with a tiny bit of fantasy flair", and the owner picked **Court Border**: a
white card, the narrow patterned band of a court card, corner pips drawn as small crystals.

**Art.** Painted with `codex-art.ps1` on magenta, Diamonds first, then Hearts, Spades and Clubs with the Diamonds card as
the reference so all four share one geometry (measured within 1px). Keyed to alpha and fitted onto the 800x1244 plate
template. Masters: `C:\Game Assets\Ascent Art\Codex Tests\playing-card-plate-final-court\`.

**Code.**
- `CardPlateLook.frames`: a plate may carry several frames (SETTINGS `variants`, files `<id>-frame-<name>.webp`).
- `plateFrameFor(look, key)`: an FNV-1a hash of the card's uid (else its card id) picks the frame. No stored state, no
  draw from the run's seeded RNG, so replays are untouched and a card keeps its suit.
- `Card.tsx` draws that frame (glow and frame layer); `plateLookUrls` preloads all four.
- Catalog: `plate_playing_card`, Ancient, crate (mirrored in `supabase/functions/_shared/progressionCosmetics.ts`).
  Ancient per-item odds move from 3/40 to 3/41.

**Seat.** Dark interior, `interiorSx 1.087, interiorSy 1.03, interiorY -0.0516` from `plates:build --fit`, no text
darkening. Checked on real cards in the dev build; not yet tuned by the owner in the Card Plate Editor.

**Cost note.** Four 800x1244 frames only load for a player who wears the plate (or faces one with opponent cosmetics on).
The Collection picture shows Spades only.
