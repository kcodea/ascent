# The Sunken Archive's lake gets a depth

Mike (2026-12-29): "we need to fix the sunken archive parallax effect. it looks TERRIBLE", and "there are also some water effects that are showing throught he blur while on the hero select screen".

- **Why it looked wrong.** It was cut the Cascades' way: rigid pieces over a ground at depth 0. That suits cloud; here the ground is a lake with things standing in it, so every foot slid on the water.
  The rotunda also slid against the gallery it is built onto, and the `clean` + `fade` zones under the boat had erased half the mooring rock, even at rest.
- **Now (`LocationDef.lake`).** The ground reads the depth map again (as The Outskirts does), and `lakebed()` in `layers.py` draws it: water depth is linear down the picture, each upright thing sits in one
  area of constant depth (so nothing leans), and only the cliffs between ease. Rotunda 0.05, boat, post and reeds 0.165, altar 0.25: the water at each foot. Lights carry the water's depth too.
- **Lesson: a piece whose foot has the ground's depth needs no edge there.** The hull and the steps carry a strip of their own water and fade out over it (`fade` + `faded`), which also hides the cut.
- **Lesson: perspective ripples (`surf`) fan out from the middle.** At the sides of a wide lake they become slanted hairlines. Hero select has its own level swell now (`swell`), in every location with water.
- **The sources.** The owner's paintings (`C:/Game Assets/Ascent Art/Locations`) were not on the computer used, so the 1440-row painting was put back together from the shipped layers, and the lost
  corner taken from `flat.webp` (800 rows: a little softer). Running `layers.py a` on the real paintings with the same specs would sharpen that corner.
- **Not checked:** frame rate on a real graphics card. The ground costs three more texture reads a pixel, the same as The Outskirts.
