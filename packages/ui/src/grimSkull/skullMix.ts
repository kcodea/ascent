/** GRIM'S SKULL BREAKS (R-GRIM-SKULL-01), the owner-picked "Bone and bell": when (ms at 1x), the clip, gain,
 *  rate. The last one is the shards landing, one sound however many Beasts they strike. Owner 2026-12-19: "all of these
 *  new effects that we've added so far feel a bit loud", so every gain is 0.46 of the first build: about -24 dB as
 *  played, level with the game's other special effects. The balance between the four is the picked one. */
export const GRIM_SKULL_MIX: ReadonlyArray<readonly [number, string, number, number]> = [
  [20, 'fx/rise-low-bell', 0.196, 0.8], // the bell, at half of what the concept first had
  [250, 'fx/grim-eyes-ignite', 0.17, 1.3], // his eyes light: the first 0.3 s of `fireworks-ignite`
  [380, 'skullburst', 0.159, 1],
  [520, 'fx/ancient-tendril-death-hit', 0.241, 1],
];
