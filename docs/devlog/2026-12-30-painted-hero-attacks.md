# 2026-12-30: Four hero attacks remade from picked concepts

Kevin asked to bring the Banana Cannon "up to par" and to see concepts for any other weak attack first. After three rounds of a
playable concept page the picks were: Banana Cannon "Full Auto, Jammed In" ("yeah i like E a lot, build these updates"), Grave Call
"Soul Rip", Venom Volley "Bad Blood" ("the dinging bell sfx needs to go") and Top Rope "Slingshot". The Stampede ideas were all turned
down, so `attack_beast` is unchanged. Ids, names and rarities are unchanged.

**The approved drawing is the game's drawing.** The concept page drew every frame as a pure function of time on raw WebGL. Instead of
rebuilding that look out of Pixi sprites (which is how looks drift), the drawing itself was ported into `packages/ui/src/heroAttack/paint/`:

- An attack is a data table per tier, a list of sounds, and one `draw(list, t)`. The list is plain numbers (`paintList.ts`), so tests
  run every frame of every tier with no renderer.
- `paintRenderer.ts` draws the list inside one Pixi `RenderContainer`, on the overlay's own context: light and fire, painted pictures,
  and liquid (drops summed into a height map, then lit, so they merge like real juice). After a raw draw Pixi's cached GL state is
  reset, otherwise its next sprite draws with ours.
- `paintedAttack.ts` is the one runner: formation, clock, camera, portraits, sound, reduced motion and every way out.

Things worth knowing:

- **Portraits stay real DOM elements.** They sit under the overlay, so the painter rubs a round hole in the light wherever a portrait
  should be in front. The matrix turns about the middle of the round picture, not of its box (your portrait's box is taller than it).
- **The empty socket.** The board paints a black disc under each resting portrait. `SocketShade` (moved out of the old wrestling
  attack to `heroAttack/socketShade.ts`) turns it off while a portrait is away. Older attacks that move a portrait still show it.
- **A thrown hero needs lifting too.** `body.duel-thrown-*` raises the struck side to just under the attacker, so it passes over the
  lobby rail; its name and health stay up.
- `DamageFormationOptions.hitAt` puts the hit number where the blow lands, for a blow away from the struck hero's seat.
- Art: Oona's cannon is cut from the King Oona card and the banana is a cell of her card effect's own sheet. Nothing was redrawn.
- The cannon is drawn over the hero's portrait, not behind it as in the concept (owner, after seeing it in the game).
  Every sound is a recorded clip the game already had.
