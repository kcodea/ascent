# The sixth Shard, and the Twin Shard (2026-12-29)

- **Sixth Shard:** the owner asked for a minimal animation when the six slots fill and the Core awakens. The six sockets light, the Core draws in and lets go of one gold pulse,
  and the choice opens on that pulse (430 ms after it starts). `STIR` / `drawStir` / `stirPose` in `coreShard/`, rule R-FX-CORE-STIR-01.
- **Twin Shard:** the Twin Core doubled the Discover, and the Discovered Shard went in once. Now it is one Discover, and the pick is added twice (R-CORE-TWIN-01).
- **Its Discover waits:** it used to open while the Twin Shard was still flying to the Core. `useCoreSettled` now holds `shard:` offers as it holds `core:` ones.
